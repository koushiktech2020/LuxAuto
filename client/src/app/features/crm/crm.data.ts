import { BadgeTone } from '@app/shared/ui/badge/badge';

/** A buyer moving through the pipeline, as the API returns it. Dates are ISO strings. */
export interface Lead {
  id: string;
  name: string;
  car: string;
  value: number;
  note: string;
  stageId: string;
  /** Order within its column, lowest first. */
  position: number;
  /** True once the lead sits in the stage that counts as a sale. */
  won: boolean;
  followUpAt?: string;
  createdAt: string;
  updatedAt: string;
}

/** A column of the board, with its leads in order and the running total of their value. */
export interface Stage {
  id: string;
  name: string;
  tone: BadgeTone;
  /** `won` marks the stage where a lead counts as a sale. */
  kind: 'open' | 'won';
  order: number;
  total: number;
  leads: Lead[];
}

/**
 * A lead together with the *name* of the column it is in. The board moves these around while a
 * card is dragged, so the column here can be ahead of `lead.stageId` until the server confirms.
 */
export interface NewLead {
  stage: string;
  lead: Lead;
}

/** What the form collects, and what is sent to create (or, in part, to change) a lead. */
export interface LeadDraft {
  name: string;
  car: string;
  value: number;
  note: string;
  stageId: string;
  /** When someone should get back to the buyer; null for no date. */
  followUpAt: string | null;
}

/** A car the form suggests, with the price that fills in the deal value. */
export interface CarSuggestion {
  label: string;
  price: number;
}
