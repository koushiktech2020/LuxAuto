import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { Admin } from '../src/modules/admins/admin.model';
import { RefreshToken } from '../src/modules/auth/refresh-token.model';
import { ADMIN_EMAIL, PASSWORD, V1, api, app, as, login, seedTeam, useDatabase } from './helpers';

useDatabase();
beforeAll(seedTeam);

const credentials = { email: ADMIN_EMAIL, password: PASSWORD };

/** The refresh cookie ("luxauto_rt=...") from a response, as it would be sent back. */
function refreshCookie(response: request.Response): string {
  const cookies = response.headers['set-cookie'] as unknown as string[];
  const cookie = cookies.find((entry) => entry.startsWith('luxauto_rt='));
  if (!cookie) {
    throw new Error('No refresh cookie in response');
  }
  return cookie.split(';')[0] as string;
}

describe('POST /auth/login', () => {
  it('returns an access token, the profile and an http-only refresh cookie', async () => {
    const response = await api().post(`${V1}/auth/login`).send(credentials).expect(200);

    const { data } = response.body;
    expect(typeof data.accessToken).toBe('string');
    expect(data.expiresIn).toBe(900);
    expect(data.admin).toMatchObject({ email: ADMIN_EMAIL, role: { name: 'Super Admin' } });
    expect(data.admin.access.settings).toBe('full');
    expect(JSON.stringify(response.body)).not.toMatch(/passwordHash|_id|__v/);

    const cookie = (response.headers['set-cookie'] as unknown as string[])[0] as string;
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Path=\/api\/v1\/auth/);
    expect(cookie).toMatch(/SameSite=Strict/i);
  });

  it('does not reveal whether the e-mail or the password was wrong', async () => {
    const wrongPassword = await api()
      .post(`${V1}/auth/login`)
      .send({ ...credentials, password: 'Wrong-pass-1' })
      .expect(401);
    const unknownEmail = await api()
      .post(`${V1}/auth/login`)
      .send({ email: 'nobody@luxauto.example', password: PASSWORD })
      .expect(401);

    // Same answer either way (request id and time naturally differ).
    expect(wrongPassword.body.message).toBe(unknownEmail.body.message);
    expect(wrongPassword.body.error).toEqual(unknownEmail.body.error);
    expect(wrongPassword.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('treats the e-mail case-insensitively', async () => {
    await api()
      .post(`${V1}/auth/login`)
      .send({ email: ` ${ADMIN_EMAIL.toUpperCase()} `, password: PASSWORD })
      .expect(200);
  });

  it('rejects a malformed body with field-level details', async () => {
    const response = await api()
      .post(`${V1}/auth/login`)
      .send({ email: 'not-an-email' })
      .expect(422);

    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    const paths = response.body.error.details.map((detail: { path: string }) => detail.path);
    expect(paths).toEqual(expect.arrayContaining(['body.email', 'body.password']));
  });

  it('refuses a disabled account even with the right password', async () => {
    await Admin.updateOne({ email: 'support@luxauto.example' }, { status: 'disabled' });
    const response = await api()
      .post(`${V1}/auth/login`)
      .send({ email: 'support@luxauto.example', password: PASSWORD })
      .expect(403);
    expect(response.body.error.code).toBe('ACCOUNT_DISABLED');
    await Admin.updateOne({ email: 'support@luxauto.example' }, { status: 'active' });
  });
});

describe('access tokens', () => {
  it('are required, and checked, on protected routes', async () => {
    await api().get(`${V1}/auth/me`).expect(401);
    await api().get(`${V1}/auth/me`).set('Authorization', 'Bearer garbage').expect(401);
    await api().get(`${V1}/auth/me`).set('Authorization', 'Basic abc').expect(401);

    const token = await login(ADMIN_EMAIL);
    const response = await api().get(`${V1}/auth/me`).set(as(token)).expect(200);
    expect(response.body.data.email).toBe(ADMIN_EMAIL);
  });

  it('are rejected when expired, signed with another key or for another audience', async () => {
    const admin = await Admin.findOne({ email: ADMIN_EMAIL });
    const claims = { subject: admin?.id, issuer: 'luxauto-api', audience: 'luxauto-admin' };
    const secret = process.env['JWT_ACCESS_SECRET'] as string;

    const expired = jwt.sign({}, secret, { ...claims, expiresIn: -10 });
    const foreignKey = jwt.sign({}, 'another-secret-another-secret-another!', {
      ...claims,
      expiresIn: 60,
    });
    const wrongAudience = jwt.sign({}, secret, {
      ...claims,
      audience: 'someone-else',
      expiresIn: 60,
    });
    const unsigned = jwt.sign({}, '', { ...claims, algorithm: 'none' });

    for (const token of [expired, foreignKey, wrongAudience, unsigned]) {
      const response = await api().get(`${V1}/auth/me`).set(as(token)).expect(401);
      expect(response.body.error.code).toBe('INVALID_TOKEN');
    }
  });

  it('stop working as soon as the account is disabled', async () => {
    const token = await login('editor@luxauto.example');
    await api().get(`${V1}/auth/me`).set(as(token)).expect(200);

    await Admin.updateOne({ email: 'editor@luxauto.example' }, { status: 'disabled' });
    await api().get(`${V1}/auth/me`).set(as(token)).expect(401);
    await Admin.updateOne({ email: 'editor@luxauto.example' }, { status: 'active' });
  });
});

describe('refresh tokens', () => {
  it('rotate on every use, and a replayed token ends the whole session', async () => {
    const first = await api().post(`${V1}/auth/login`).send(credentials).expect(200);
    const original = refreshCookie(first);

    const second = await api().post(`${V1}/auth/refresh`).set('Cookie', original).expect(200);
    const rotated = refreshCookie(second);
    expect(rotated).not.toBe(original);
    expect(second.body.data.accessToken).not.toBe(first.body.data.accessToken);

    // Replaying the first token is a sign it leaked: it fails and takes the rotated one with it.
    const replay = await api().post(`${V1}/auth/refresh`).set('Cookie', original).expect(401);
    expect(replay.body.error.code).toBe('REFRESH_TOKEN_REUSED');
    await api().post(`${V1}/auth/refresh`).set('Cookie', rotated).expect(401);
  });

  it('are stored hashed, never in clear', async () => {
    const response = await api().post(`${V1}/auth/login`).send(credentials).expect(200);
    const raw = refreshCookie(response).split('=')[1] as string;

    expect(await RefreshToken.countDocuments({ tokenHash: raw })).toBe(0);
    expect(await RefreshToken.countDocuments({ tokenHash: /^[a-f0-9]{64}$/ })).toBeGreaterThan(0);
  });

  it('cannot be used without the cookie', async () => {
    const response = await api().post(`${V1}/auth/refresh`).expect(401);
    expect(response.body.error.code).toBe('INVALID_REFRESH_TOKEN');
  });

  it('are revoked by logout', async () => {
    const agent = request.agent(app);
    const loginResponse = await agent.post(`${V1}/auth/login`).send(credentials).expect(200);
    const cookie = refreshCookie(loginResponse);

    await agent.post(`${V1}/auth/logout`).expect(200);
    await api().post(`${V1}/auth/refresh`).set('Cookie', cookie).expect(401);
  });
});

describe('POST /auth/change-password', () => {
  it('checks the current password, then signs out every other session', async () => {
    const session = await api().post(`${V1}/auth/login`).send({
      email: 'sales@luxauto.example',
      password: PASSWORD,
    });
    const token = session.body.data.accessToken as string;
    const oldRefresh = refreshCookie(session);

    await api()
      .post(`${V1}/auth/change-password`)
      .set(as(token))
      .send({ currentPassword: 'Not-my-password1', newPassword: 'Brand-new-pass-9' })
      .expect(403);

    await api()
      .post(`${V1}/auth/change-password`)
      .set(as(token))
      .send({ currentPassword: PASSWORD, newPassword: 'short' })
      .expect(422);

    const changed = await api()
      .post(`${V1}/auth/change-password`)
      .set(as(token))
      .send({ currentPassword: PASSWORD, newPassword: 'Brand-new-pass-9' })
      .expect(200);
    expect(changed.body.data.accessToken).toBeTruthy(); // this device stays signed in

    await api().post(`${V1}/auth/refresh`).set('Cookie', oldRefresh).expect(401);
    await api()
      .post(`${V1}/auth/login`)
      .send({ email: 'sales@luxauto.example', password: PASSWORD })
      .expect(401);
    await api()
      .post(`${V1}/auth/login`)
      .send({ email: 'sales@luxauto.example', password: 'Brand-new-pass-9' })
      .expect(200);
  });
});
