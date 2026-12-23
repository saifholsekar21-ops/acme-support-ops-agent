// Shared domain contracts for the customer, agent and admin workspaces.
export type Ticket={id:string;ticket_number:string;subject:string;message:string;category:string|null;priority:string|null;sentiment:string|null;department:string|null;confidence:number|null;ai_reason:string|null;draft_response:string|null;ai_action:string|null;status:string;review_status:string;assigned_to:string|null;team_id:string|null;first_response_due_at:string|null;first_responded_at:string|null;resolution_due_at:string|null;resolved_at:string|null;created_at:string};
export type TicketComment={id:string;ticket_id:string;author_id:string|null;body:string;is_internal:boolean;created_at:string};
export type TicketEvent={id:string;event_type:string;details:Record<string,unknown>;created_at:string};
export type TeamMember={team_id:string;user_id:string;team_role:string};
export type SlaTicket={id:string;priority:string|null;first_response_due_at:string|null;first_responded_at:string|null;resolution_due_at:string|null;resolved_at:string|null};
export type Team={id:string;name:string;slug?:string};
export type Agent={id:string;full_name:string|null;role:string};
export type UserAccount={id:string;full_name:string|null;role:string};
export type Article={id:string;title:string;slug:string;summary:string;content:string;category:string;is_published:boolean;updated_at:string};
export type Feedback={id:string;ticket_id:string;customer_id:string;rating:number;comment:string;created_at:string};
export type Analytics={total:number;open:number;needsReview:number;critical:number;firstResponseBreaches:number;resolutionBreaches:number;firstResponseSlaPercent:number|null;resolutionSlaPercent:number|null;averageResolutionHours:number|null;averageRating:number|null;feedbackCount:number};
export type Profile={id:string;full_name:string|null;role:string};
