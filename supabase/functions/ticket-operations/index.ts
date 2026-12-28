import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import {
  canAccessTicket, canAddInternalNote, canAssignTicket, canChangeTicketStatus,
  canManageKnowledge, canManageTeams, canManageUsers, canPublishKnowledge,
  canSubmitFeedback, isStaffRole
} from "../_shared/support-policy.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json"
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });
const clean = (value: unknown, max: number) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";
const slugify = (value: string) =>
  value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) return json({ error: "Server configuration is incomplete." }, 500);

  const authorization = request.headers.get("Authorization") ?? "";
  const token = authorization.replace(/^Bearer\s+/i, "");
  if (!token || token === authorization) return json({ error: "Sign in is required." }, 401);

  const authClient = createClient(url, anon, { global: { headers: { Authorization: "Bearer " + token } } });
  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  if (authError || !authData.user) return json({ error: "Your session is invalid or expired." }, 401);

  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const user = authData.user;
  const { data: profile } = await admin.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (!profile) return json({ error: "Your account profile is not ready." }, 403);

  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return json({ error: "Invalid JSON body." }, 400); }
  const staff = isStaffRole(profile.role);

  if (body.action === "get_admin_workspace") {
    if (!staff) return json({ error: "Staff access is required." }, 403);
    const [teamsResult, agentsResult, usersResult, membersResult, ticketsResult, feedbackResult, articlesResult] = await Promise.all([
      admin.from("teams").select("id,name,slug,created_at").order("name"),
      admin.from("profiles").select("id,full_name,role").in("role", ["agent", "admin"]).order("full_name"),
      admin.from("profiles").select("id,full_name,role").order("full_name").limit(500),
      admin.from("team_members").select("team_id,user_id,team_role"),
      admin.from("tickets").select("id,status,priority,review_status,created_at,first_response_due_at,first_responded_at,resolution_due_at,resolved_at,assigned_to,team_id").order("created_at", { ascending: false }).limit(1000),
      admin.from("ticket_feedback").select("id,ticket_id,customer_id,rating,comment,created_at").order("created_at", { ascending: false }).limit(500),
      admin.from("knowledge_articles").select("id,title,slug,summary,content,category,is_published,updated_at").order("updated_at", { ascending: false }).limit(100)
    ]);
    const failure = [teamsResult, agentsResult, usersResult, membersResult, ticketsResult, feedbackResult, articlesResult].find(r => r.error);
    if (failure) return json({ error: "Workspace data could not be loaded." }, 500);
    const rows = ticketsResult.data ?? [];
    const now = Date.now();
    const openRows = rows.filter(t => !["closed", "resolved"].includes(t.status));
    const firstEligible = rows.filter(t => t.first_response_due_at && (t.first_responded_at || new Date(t.first_response_due_at).getTime() < now));
    const resolutionEligible = rows.filter(t => t.resolution_due_at && (t.resolved_at || new Date(t.resolution_due_at).getTime() < now));
    const firstMet = firstEligible.filter(t => t.first_responded_at && new Date(t.first_responded_at).getTime() <= new Date(t.first_response_due_at!).getTime()).length;
    const resolutionMet = resolutionEligible.filter(t => t.resolved_at && new Date(t.resolved_at).getTime() <= new Date(t.resolution_due_at!).getTime()).length;
    const firstBreached = openRows.filter(t => !t.first_responded_at && t.first_response_due_at && new Date(t.first_response_due_at).getTime() < now).length;
    const resolutionBreaches = openRows.filter(t => t.resolution_due_at && new Date(t.resolution_due_at).getTime() < now).length;
    const avgResolutionHours = (() => {
      const durations = rows.filter(t => t.resolved_at).map(t => (new Date(t.resolved_at!).getTime() - new Date(t.created_at).getTime()) / 3600000).filter(n => n >= 0);
      return durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length * 10) / 10 : null;
    })();
    const ratings = (feedbackResult.data ?? []).map(f => Number(f.rating));
    return json({
      teams: teamsResult.data ?? [], agents: agentsResult.data ?? [], users: usersResult.data ?? [], members: membersResult.data ?? [],
      articles: articlesResult.data ?? [], feedback: feedbackResult.data ?? [],
      analytics: {
        total: rows.length, open: openRows.length,
        needsReview: rows.filter(t => ["pending", "awaiting_human_triage"].includes(t.review_status)).length,
        critical: openRows.filter(t => t.priority === "Critical").length,
        firstResponseBreaches: firstBreached, resolutionBreaches,
        firstResponseSlaPercent: firstEligible.length ? Math.round(firstMet / firstEligible.length * 100) : null,
        resolutionSlaPercent: resolutionEligible.length ? Math.round(resolutionMet / resolutionEligible.length * 100) : null,
        averageResolutionHours: avgResolutionHours,
        averageRating: ratings.length ? Math.round(ratings.reduce((a,b)=>a+b,0) / ratings.length * 10) / 10 : null,
        feedbackCount: ratings.length
      },
      slaTickets: openRows.filter(t => (t.first_response_due_at && !t.first_responded_at && new Date(t.first_response_due_at).getTime() - now < 86400000) || (t.resolution_due_at && new Date(t.resolution_due_at).getTime() - now < 86400000))
    });
  }

  if (body.action === "get_ticket_workspace") {
    const ticketId = clean(body.ticket_id, 64);
    if (!ticketId) return json({ error: "Ticket ID is required." }, 400);
    const { data: ticket } = await admin.from("tickets").select("id,created_by").eq("id", ticketId).maybeSingle();
    if (!ticket || !canAccessTicket(profile.role, user.id, ticket.created_by)) return json({ error: "Ticket not found." }, 404);
    let commentsQuery = admin.from("ticket_comments").select("id,ticket_id,author_id,body,is_internal,created_at").eq("ticket_id", ticketId).order("created_at", { ascending: true }).limit(100);
    if (!staff) commentsQuery = commentsQuery.eq("is_internal", false);
    const { data: comments, error: commentsError } = await commentsQuery;
    if (commentsError) return json({ error: "Ticket conversation could not be loaded." }, 500);
    if (!staff) return json({ comments: comments ?? [], teams: [], agents: [] });
    const [{ data: teams, error: teamsError }, { data: agents, error: agentsError }] = await Promise.all([
      admin.from("teams").select("id,name").order("name"),
      admin.from("profiles").select("id,full_name,role").in("role", ["admin", "agent"]).order("full_name")
    ]);
    if (teamsError || agentsError) return json({ error: "Staff workspace data could not be loaded." }, 500);
    return json({ comments: comments ?? [], teams: teams ?? [], agents: agents ?? [] });
  }

  if (body.action === "add_comment") {
    const ticketId = clean(body.ticket_id, 64);
    const comment = clean(body.body, 10000);
    const internal = body.is_internal === true;
    if (!ticketId || !comment) return json({ error: "Ticket and comment are required." }, 400);
    if (internal && !canAddInternalNote(profile.role)) return json({ error: "Only staff can add internal notes." }, 403);
    const { data: ticket } = await admin.from("tickets").select("id,created_by").eq("id", ticketId).maybeSingle();
    if (!ticket || !canAccessTicket(profile.role, user.id, ticket.created_by)) return json({ error: "Ticket not found." }, 404);
    const { data, error } = await admin.from("ticket_comments")
      .insert({ ticket_id: ticketId, author_id: user.id, body: comment, is_internal: internal })
      .select("id,ticket_id,author_id,body,is_internal,created_at").single();
    if (error) return json({ error: "Comment could not be saved." }, 500);
    await admin.from("ticket_events").insert({ ticket_id: ticketId, actor_id: user.id, event_type: internal ? "internal_note_added" : "comment_added", details: {} });
    return json({ comment: data }, 201);
  }

  if (body.action === "submit_feedback") {
    const ticketId = clean(body.ticket_id, 64);
    const rating = Number(body.rating);
    const comment = clean(body.comment, 2000);
    if (!ticketId || !Number.isInteger(rating) || rating < 1 || rating > 5) return json({ error: "Provide a ticket and a rating from 1 to 5." }, 400);
    const { data: ticket } = await admin.from("tickets").select("id,created_by,status").eq("id", ticketId).maybeSingle();
    if (!ticket || !canSubmitFeedback(user.id, ticket.created_by, ticket.status)) return json({ error: "Feedback is available only to the ticket owner after resolution." }, 409);
    const { data, error } = await admin.from("ticket_feedback")
      .insert({ ticket_id: ticketId, customer_id: user.id, rating, comment })
      .select("id,ticket_id,rating,comment,created_at").single();
    if (error) return json({ error: "Feedback may already have been submitted." }, 409);
    return json({ feedback: data }, 201);
  }

  if (body.action === "set_ticket_status") {
    if (!staff) return json({ error: "Only support staff can change ticket status." }, 403);
    const ticketId = clean(body.ticket_id, 64);
    const status = clean(body.status, 32);
    if (!ticketId || !["new", "awaiting_review", "escalated", "open", "in_progress", "resolved", "closed"].includes(status)) return json({ error: "Choose a valid ticket status." }, 400);
    const { data: current } = await admin.from("tickets").select("id,status,priority").eq("id", ticketId).maybeSingle();
    if (!current) return json({ error: "Ticket not found." }, 404);
    if (!canChangeTicketStatus(profile.role, current.priority, status)) return json({ error: "Critical tickets require administrator oversight before closure." }, 409);
    const { data, error } = await admin.from("tickets").update({ status }).eq("id", ticketId).eq("status", current.status).select("id,status,resolved_at,first_response_due_at,resolution_due_at").maybeSingle();
    if (error || !data) return json({ error: "Ticket changed while the status update was being saved. Refresh and try again." }, 409);
    await admin.from("ticket_events").insert({ ticket_id: ticketId, actor_id: user.id, event_type: "status_changed", details: { from: current.status, to: status } });
    return json({ ticket: data });
  }

  if (body.action === "assign_ticket") {
    if (!canAssignTicket(profile.role)) return json({ error: "Only support staff can assign tickets." }, 403);
    const ticketId = clean(body.ticket_id, 64);
    const assignee = clean(body.assigned_to, 64);
    const teamId = body.team_id === null ? null : clean(body.team_id, 64);
    if (!ticketId) return json({ error: "Ticket is required." }, 400);
    if (assignee) {
      const { data: target } = await admin.from("profiles").select("role").eq("id", assignee).maybeSingle();
      if (!target || !["agent", "admin"].includes(target.role)) return json({ error: "Assignee must be a staff account." }, 400);
      if (teamId) {
        const { data: membership } = await admin.from("team_members").select("user_id").eq("team_id", teamId).eq("user_id", assignee).maybeSingle();
        if (!membership) return json({ error: "Assignee must belong to the selected team." }, 400);
      }
    }
    if (teamId) {
      const { data: team } = await admin.from("teams").select("id").eq("id", teamId).maybeSingle();
      if (!team) return json({ error: "Selected team does not exist." }, 400);
    }
    const { data, error } = await admin.from("tickets").update({ assigned_to: assignee || null, team_id: teamId })
      .eq("id", ticketId).select("id,ticket_number,assigned_to,team_id").maybeSingle();
    if (error || !data) return json({ error: "Assignment could not be saved." }, 500);
    await admin.from("ticket_events").insert({ ticket_id: ticketId, actor_id: user.id, event_type: "ticket_assigned", details: { assigned_to: assignee || null, team_id: teamId } });
    return json({ ticket: data });
  }

  if (body.action === "set_user_role") {
    if (!canManageUsers(profile.role)) return json({ error: "Only admins can manage staff roles." }, 403);
    const userId = clean(body.user_id, 64);
    const role = clean(body.role, 32);
    if (!userId || !["agent", "customer"].includes(role)) return json({ error: "Choose a valid user and role." }, 400);
    const { data: target } = await admin.from("profiles").select("id,role").eq("id", userId).maybeSingle();
    if (!target) return json({ error: "User not found." }, 404);
    if (target.role === "admin") return json({ error: "Administrator roles cannot be changed from this screen." }, 403);
    const { data, error } = await admin.from("profiles").update({ role }).eq("id", userId).select("id,full_name,role").single();
    if (error) return json({ error: "User role could not be updated." }, 500);
    if (role === "customer") {
      await admin.from("team_members").delete().eq("user_id", userId);
      await admin.from("tickets").update({ assigned_to: null }).eq("assigned_to", userId);
    }
    return json({ user: data });
  }

  if (body.action === "create_team") {
    if (!canManageTeams(profile.role)) return json({ error: "Only admins can create teams." }, 403);
    const name = clean(body.name, 80);
    const slug = slugify(clean(body.slug, 80) || name);
    if (name.length < 2 || !slug) return json({ error: "A valid team name is required." }, 400);
    const { data, error } = await admin.from("teams").insert({ name, slug }).select("id,name,slug").single();
    if (error) return json({ error: "Team could not be created. The name or slug may already exist." }, 409);
    return json({ team: data }, 201);
  }

  if (body.action === "add_team_member") {
    if (!canManageTeams(profile.role)) return json({ error: "Only admins can manage team membership." }, 403);
    const teamId = clean(body.team_id, 64);
    const memberId = clean(body.user_id, 64);
    if (!teamId || !memberId) return json({ error: "Team and user are required." }, 400);
    const { data: target } = await admin.from("profiles").select("role").eq("id", memberId).maybeSingle();
    if (!target || !["agent", "admin"].includes(target.role)) return json({ error: "Only staff accounts can join a team." }, 400);
    const { data, error } = await admin.from("team_members").upsert({ team_id: teamId, user_id: memberId, team_role: body.team_role === "lead" ? "lead" : "member" })
      .select("team_id,user_id,team_role").single();
    if (error) return json({ error: "Team membership could not be saved." }, 500);
    return json({ membership: data }, 201);
  }

  if (body.action === "save_article") {
    if (!canManageKnowledge(profile.role)) return json({ error: "Only support staff can manage knowledge articles." }, 403);
    const id = clean(body.id, 64);
    const title = clean(body.title, 180);
    const content = clean(body.content, 30000);
    const summary = clean(body.summary, 500);
    const category = clean(body.category, 80) || "General";
    const slug = slugify(clean(body.slug, 100) || title);
    if (title.length < 3 || content.length < 1 || !slug) return json({ error: "Article title, slug, and content are required." }, 400);
    let existingPublished = false;
    if (id) {
      const { data: existing } = await admin.from("knowledge_articles").select("id,is_published").eq("id", id).maybeSingle();
      if (!existing) return json({ error: "Article not found." }, 404);
      existingPublished = existing.is_published === true;
    }
    const isPublished = canPublishKnowledge(profile.role) ? body.is_published === true : (id ? existingPublished : false);
    const payload = { title, slug, summary, content, category, is_published: isPublished, created_by: user.id, updated_at: new Date().toISOString() };
    const query = id
      ? admin.from("knowledge_articles").update(payload).eq("id", id)
      : admin.from("knowledge_articles").insert(payload);
    const { data, error } = await query.select("id,title,slug,summary,content,category,is_published,updated_at").single();
    if (error) return json({ error: "Article could not be saved. Check that its slug is unique." }, 409);
    return json({ article: data }, id ? 200 : 201);
  }

  if (body.action === "list_articles") {
    const query = admin.from("knowledge_articles").select("id,title,slug,summary,content,category,is_published,updated_at").order("updated_at", { ascending: false }).limit(100);
    const { data, error } = staff ? await query : await query.eq("is_published", true);
    if (error) return json({ error: "Articles could not be loaded." }, 500);
    return json({ articles: data ?? [] });
  }

  return json({ error: "Unknown action." }, 400);
});
