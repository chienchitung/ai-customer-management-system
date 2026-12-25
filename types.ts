// Enum for the different stages of a customer in the sales pipeline.
export enum CustomerStatus {
  LEAD = 'Lead',
  PROSPECT = 'Prospect',
  NEGOTIATION = 'Negotiation',
  CLOSED_WON = 'Closed (Won)',
  CLOSED_LOST = 'Closed (Lost)',
}

// Enum for the types of interactions with a customer.
export enum InteractionType {
  EMAIL = 'Email',
  CALL = 'Call',
  MEETING = 'Meeting',
  NOTE = 'Note',
}

// Interface representing a single interaction with a customer.
export interface Interaction {
  id: string;
  type: InteractionType;
  date: string; // Stored as 'YYYY-MM-DD'
  summary: string;
  source?: 'gmail';
  externalId?: string; // e.g. Gmail message id, used to avoid logging the same email twice
}

// Interface for a key contact at the customer's company.
export interface KeyContact {
    id: string;
    name: string;
    title: string;
}

// A product or service sold to the customer. Prices are in the deal's currency.
export interface Product {
    id: string;
    name: string;
    quantity?: number;
    unitPrice?: number;
    expiresOn?: string; // License, contract or warranty end, 'YYYY-MM-DD'
}

// A meeting with the customer, in local time.
export interface Meeting {
    id: string;
    title: string;
    date: string; // 'YYYY-MM-DD'
    start: string; // 'HH:MM'
    end: string; // 'HH:MM', same day
    location?: string; // Address or video link
    notes?: string;
    logged?: boolean; // The outcome has been recorded in the interactions
}

// Interface for the next actionable step.
export interface NextAction {
    description: string;
    dueDate: string; // Stored as 'YYYY-MM-DD'
}

// Interface representing a customer.
export interface Customer {
  id: string;
  name: string;
  company: string;
  email: string;
  status: CustomerStatus;
  lastContact: string; // Stored as 'YYYY-MM-DD'
  interactions: Interaction[];
  // Enhanced Customer Intelligence Fields
  dealValue?: number;
  dealCurrency?: string; // ISO currency; legacy records default to USD
  products?: Product[];
  meetings?: Meeting[];
  keyContacts?: KeyContact[];
  customerPainPoints?: string[];
  competitors?: string[];
  // Proactive Task Management
  nextAction?: NextAction;
  closedReason?: string; // For Closed-Lost/Won analysis
  createdAt?: string; // 'YYYY-MM-DD'
  statusHistory?: StatusChange[]; // Oldest first; used for stage-duration analytics
}

// A record of when a customer entered a pipeline stage.
export interface StatusChange {
  status: CustomerStatus;
  date: string; // 'YYYY-MM-DD'
}

// Enum for the types of AI suggestions available.
export enum AISuggestionType {
    NEXT_STEP = 'nextStep',
    SUMMARY = 'summarize',
    DRAFT_EMAIL = 'draftEmail',
    MEETING_BRIEF = 'meetingBrief',
}
