export type Skill = "Reading" | "Listening" | "Writing" | "Speaking";

export interface Attempt {
  id: string;
  title: string;
  skill: Skill;
  dateISO: string;
  score?: number;
  band?: number;
  scoreUnit?: "band" | "percent";
  durationMin: number;
}

export interface PlacementStatus {
  completed: boolean;
  attemptId: string;
  examId?: string;
  level: string;
  band: number;
}
