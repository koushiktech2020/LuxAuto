// Runs before every test file, ahead of any import of the app (which reads these once).
process.env['NODE_ENV'] = 'test';
process.env['MONGODB_URI'] = 'mongodb://127.0.0.1:27017/unused-in-tests';
process.env['JWT_ACCESS_SECRET'] = 'test-secret-test-secret-test-secret-test-secret';
process.env['BCRYPT_ROUNDS'] = '4'; // the minimum: hashing is the slowest part of the suite
process.env['LOG_LEVEL'] = 'silent';
