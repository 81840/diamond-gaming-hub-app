import { supabase } from "@/lib/supabase";

export const tournamentFormats = ["points", "knockout", "hybrid"] as const;
export const tournamentStatuses = [
  "upcoming",
  "ongoing",
  "completed",
  "cancelled",
] as const;
export const tournamentMatchStatuses = {
  scheduled: "scheduled",
  completed: "completed",
} as const;

export type TournamentFormat = (typeof tournamentFormats)[number];
export type TournamentStatus = (typeof tournamentStatuses)[number];

export type Tournament = {
  id: string;
  title: string;
  game: string;
  format: TournamentFormat;
  max_participants: number;
  points_win: number;
  points_draw: number;
  points_loss: number;
  prize: string | null;
  entry_fee: number;
  prize_first: number;
  prize_second: number;
  prize_third: number;
  scheduled_at: string;
  status: TournamentStatus;
  created_at: string;
};

export type TournamentParticipant = {
  id: string;
  tournament_id: string;
  customer_id: string;
  participant_name: string;
  created_at: string;
};

export type TournamentMatch = {
  id: string;
  tournament_id: string;
  participant_a_id: string;
  participant_b_id: string;
  score_a: number | null;
  score_b: number | null;
  status: string;
  created_at: string;
};

export type TournamentCreateInput = Omit<
  Tournament,
  "id" | "created_at"
>;

export type TournamentStanding = {
  rank: number;
  participant_id: string;
  player: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  diff: number;
  points: number;
};

export const tournamentSelect =
  "id, title, game, format, max_participants, points_win, points_draw, points_loss, prize, entry_fee, prize_first, prize_second, prize_third, scheduled_at, status, created_at";

const participantSelect =
  "id, tournament_id, customer_id, participant_name, created_at";
const matchSelect =
  "id, tournament_id, participant_a_id, participant_b_id, score_a, score_b, status, created_at";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonnegativeInteger(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0
  );
}

function parseAmount(value: unknown): number | null {
  const amount = typeof value === "number" ? value : Number(value);
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
}

export function isTournamentFormat(value: unknown): value is TournamentFormat {
  return (
    typeof value === "string" &&
    tournamentFormats.some((format) => format === value)
  );
}

export function isTournamentStatus(value: unknown): value is TournamentStatus {
  return (
    typeof value === "string" &&
    tournamentStatuses.some((status) => status === value)
  );
}

export function tournamentFormatLabel(format: TournamentFormat): string {
  if (format === "points") return "نقاط";
  if (format === "knockout") return "إقصائي";
  return "هجين";
}

export function tournamentStatusLabel(status: TournamentStatus): string {
  const labels: Record<TournamentStatus, string> = {
    upcoming: "قادمة",
    ongoing: "جارية",
    completed: "مكتملة",
    cancelled: "ملغاة",
  };
  return labels[status];
}

function parseTournament(value: unknown): Tournament | null {
  if (!isRecord(value)) return null;

  const {
    id,
    title,
    game,
    format,
    max_participants,
    points_win,
    points_draw,
    points_loss,
    prize,
    entry_fee,
    prize_first,
    prize_second,
    prize_third,
    scheduled_at,
    status,
    created_at,
  } = value;
  const entryFee = parseAmount(entry_fee);
  const prizeFirst = parseAmount(prize_first);
  const prizeSecond = parseAmount(prize_second);
  const prizeThird = parseAmount(prize_third);

  if (
    typeof id !== "string" ||
    !id ||
    typeof title !== "string" ||
    !title.trim() ||
    typeof game !== "string" ||
    !game.trim() ||
    !isTournamentFormat(format) ||
    typeof max_participants !== "number" ||
    !Number.isSafeInteger(max_participants) ||
    max_participants < 2 ||
    !isNonnegativeInteger(points_win) ||
    !isNonnegativeInteger(points_draw) ||
    !isNonnegativeInteger(points_loss) ||
    (prize !== null && typeof prize !== "string") ||
    entryFee === null ||
    prizeFirst === null ||
    prizeSecond === null ||
    prizeThird === null ||
    typeof scheduled_at !== "string" ||
    !Number.isFinite(Date.parse(scheduled_at)) ||
    !isTournamentStatus(status) ||
    typeof created_at !== "string"
  ) {
    return null;
  }

  return {
    id,
    title,
    game,
    format,
    max_participants,
    points_win,
    points_draw,
    points_loss,
    prize,
    entry_fee: entryFee,
    prize_first: prizeFirst,
    prize_second: prizeSecond,
    prize_third: prizeThird,
    scheduled_at,
    status,
    created_at,
  };
}

function parseParticipant(value: unknown): TournamentParticipant | null {
  if (!isRecord(value)) return null;

  const { id, tournament_id, customer_id, participant_name, created_at } =
    value;
  if (
    typeof id !== "string" ||
    !id ||
    typeof tournament_id !== "string" ||
    !tournament_id ||
    typeof customer_id !== "string" ||
    !customer_id ||
    typeof participant_name !== "string" ||
    !participant_name.trim() ||
    typeof created_at !== "string"
  ) {
    return null;
  }

  return { id, tournament_id, customer_id, participant_name, created_at };
}

function parseMatch(value: unknown): TournamentMatch | null {
  if (!isRecord(value)) return null;

  const {
    id,
    tournament_id,
    participant_a_id,
    participant_b_id,
    score_a,
    score_b,
    status,
    created_at,
  } = value;
  if (
    typeof id !== "string" ||
    !id ||
    typeof tournament_id !== "string" ||
    !tournament_id ||
    typeof participant_a_id !== "string" ||
    !participant_a_id ||
    typeof participant_b_id !== "string" ||
    !participant_b_id ||
    (score_a !== null && !isNonnegativeInteger(score_a)) ||
    (score_b !== null && !isNonnegativeInteger(score_b)) ||
    typeof status !== "string" ||
    typeof created_at !== "string"
  ) {
    return null;
  }

  return {
    id,
    tournament_id,
    participant_a_id,
    participant_b_id,
    score_a,
    score_b,
    status,
    created_at,
  };
}

function parseRows<T>(
  value: unknown,
  parseRow: (item: unknown) => T | null
): T[] | null {
  if (!Array.isArray(value)) return null;

  const rows: T[] = [];
  for (const item of value) {
    const row = parseRow(item);
    if (!row) return null;
    rows.push(row);
  }
  return rows;
}

export async function getTournaments(): Promise<Tournament[]> {
  const { data, error } = await supabase
    .from("tournaments")
    .select(tournamentSelect)
    .order("scheduled_at", { ascending: true });

  if (error) throw new Error("تعذر تحميل البطولات: " + error.message);
  const tournaments = parseRows(data, parseTournament);
  if (!tournaments) throw new Error("تعذر قراءة بيانات البطولات.");
  return tournaments;
}

export async function createTournament(
  tournament: TournamentCreateInput
): Promise<Tournament> {
  const { data, error } = await supabase
    .from("tournaments")
    .insert(tournament)
    .select(tournamentSelect)
    .single();

  if (error) throw new Error("تعذر إنشاء البطولة: " + error.message);
  const createdTournament = parseTournament(data);
  if (!createdTournament) throw new Error("تعذر قراءة البطولة الجديدة.");
  return createdTournament;
}

export async function updateTournamentStatus(
  tournamentId: string,
  status: TournamentStatus
): Promise<void> {
  const { data, error } = await supabase
    .from("tournaments")
    .update({ status })
    .eq("id", tournamentId)
    .select("id")
    .maybeSingle();

  if (error) throw new Error("تعذر تحديث حالة البطولة: " + error.message);
  if (data?.id !== tournamentId) {
    throw new Error("لم يتم العثور على البطولة لتحديث حالتها.");
  }
}

export async function updateTournamentAwards(
  tournamentId: string,
  entryFee: number,
  prizeFirst: number,
  prizeSecond: number,
  prizeThird: number
): Promise<void> {
  const amounts = [entryFee, prizeFirst, prizeSecond, prizeThird];
  if (amounts.some((amount) => !Number.isFinite(amount) || amount < 0)) {
    throw new Error("رسوم الاشتراك والجوائز يجب أن تكون صفراً أو أكبر.");
  }

  const { data, error } = await supabase
    .from("tournaments")
    .update({
      entry_fee: entryFee,
      prize_first: prizeFirst,
      prize_second: prizeSecond,
      prize_third: prizeThird,
    })
    .eq("id", tournamentId)
    .select("id")
    .maybeSingle();

  if (error) {
    throw new Error("تعذر تحديث رسوم البطولة وجوائزها: " + error.message);
  }
  if (data?.id !== tournamentId) {
    throw new Error("لم يتم العثور على البطولة لتحديث رسومها وجوائزها.");
  }
}

export async function deleteTournament(tournamentId: string): Promise<void> {
  const { data, error } = await supabase
    .from("tournaments")
    .delete()
    .eq("id", tournamentId)
    .select("id")
    .maybeSingle();

  if (error) throw new Error("تعذر حذف البطولة: " + error.message);
  if (data?.id !== tournamentId) {
    throw new Error("لم يتم العثور على البطولة لحذفها.");
  }
}

export async function getTournamentParticipants(
  tournamentId?: string
): Promise<TournamentParticipant[]> {
  let query = supabase
    .from("tournament_participants")
    .select(participantSelect)
    .order("created_at", { ascending: true });
  if (tournamentId) query = query.eq("tournament_id", tournamentId);

  const { data, error } = await query;
  if (error) {
    throw new Error("تعذر تحميل المشاركين: " + error.message);
  }
  const participants = parseRows(data, parseParticipant);
  if (!participants) throw new Error("تعذر قراءة بيانات المشاركين.");
  return participants;
}

export async function createTournamentMatch(
  tournamentId: string,
  participantAId: string,
  participantBId: string
): Promise<TournamentMatch> {
  if (participantAId === participantBId) {
    throw new Error("يجب اختيار مشاركين مختلفين للمباراة.");
  }

  const { data, error } = await supabase
    .from("tournament_matches")
    .insert({
      tournament_id: tournamentId,
      participant_a_id: participantAId,
      participant_b_id: participantBId,
      score_a: null,
      score_b: null,
      status: tournamentMatchStatuses.scheduled,
    })
    .select(matchSelect)
    .single();

  if (error) throw new Error("تعذر إنشاء المباراة: " + error.message);
  const match = parseMatch(data);
  if (!match) throw new Error("تعذر قراءة المباراة الجديدة.");
  return match;
}

export async function getTournamentMatches(
  tournamentId?: string
): Promise<TournamentMatch[]> {
  let query = supabase
    .from("tournament_matches")
    .select(matchSelect)
    .order("created_at", { ascending: true });
  if (tournamentId) query = query.eq("tournament_id", tournamentId);

  const { data, error } = await query;
  if (error) throw new Error("تعذر تحميل المباريات: " + error.message);
  const matches = parseRows(data, parseMatch);
  if (!matches) throw new Error("تعذر قراءة بيانات المباريات.");
  return matches;
}

export async function recordTournamentMatchResult(
  matchId: string,
  scoreA: number,
  scoreB: number
): Promise<void> {
  if (
    !Number.isSafeInteger(scoreA) ||
    scoreA < 0 ||
    !Number.isSafeInteger(scoreB) ||
    scoreB < 0
  ) {
    throw new Error("أدخل نتيجتين صحيحتين، صفراً أو أكبر.");
  }

  const { error } = await supabase.rpc("record_tournament_match_result", {
    p_match_id: matchId,
    p_score_a: scoreA,
    p_score_b: scoreB,
  });
  if (error) {
    throw new Error("تعذر تسجيل نتيجة المباراة: " + error.message);
  }
}

export async function toggleTournamentRegistration(
  tournamentId: string,
  join: boolean
): Promise<void> {
  const { error } = await supabase.rpc("toggle_tournament_registration", {
    p_tournament_id: tournamentId,
    p_join: join,
  });
  if (error) {
    throw new Error(
      join
        ? "تعذر تسجيلك في البطولة: " + error.message
        : "تعذر انسحابك من البطولة: " + error.message
    );
  }
}

export function getTournamentStandings(
  tournament: Tournament,
  participants: TournamentParticipant[],
  matches: TournamentMatch[]
): TournamentStanding[] {
  const standings = new Map<string, TournamentStanding>();
  const tournamentParticipants = participants.filter(
    (participant) => participant.tournament_id === tournament.id
  );
  for (const participant of tournamentParticipants) {
    standings.set(participant.id, {
      rank: 0,
      participant_id: participant.id,
      player: participant.participant_name,
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      diff: 0,
      points: 0,
    });
  }

  for (const match of matches) {
    if (
      match.tournament_id !== tournament.id ||
      match.status !== tournamentMatchStatuses.completed ||
      match.score_a === null ||
      match.score_b === null
    ) {
      continue;
    }

    const playerA = standings.get(match.participant_a_id);
    const playerB = standings.get(match.participant_b_id);
    if (!playerA || !playerB) continue;

    playerA.played += 1;
    playerB.played += 1;
    playerA.diff += match.score_a - match.score_b;
    playerB.diff += match.score_b - match.score_a;

    if (match.score_a > match.score_b) {
      playerA.wins += 1;
      playerB.losses += 1;
      playerA.points += tournament.points_win;
      playerB.points += tournament.points_loss;
    } else if (match.score_a < match.score_b) {
      playerB.wins += 1;
      playerA.losses += 1;
      playerB.points += tournament.points_win;
      playerA.points += tournament.points_loss;
    } else {
      playerA.draws += 1;
      playerB.draws += 1;
      playerA.points += tournament.points_draw;
      playerB.points += tournament.points_draw;
    }
  }

  return [...standings.values()]
    .sort(
      (left, right) =>
        right.points - left.points ||
        right.diff - left.diff ||
        right.wins - left.wins ||
        left.player.localeCompare(right.player)
    )
    .map((standing, index) => ({ ...standing, rank: index + 1 }));
}

export function getTournamentParticipantName(
  participantId: string,
  participants: TournamentParticipant[]
): string {
  return (
    participants.find((participant) => participant.id === participantId)
      ?.participant_name || "مشارك غير متاح"
  );
}
