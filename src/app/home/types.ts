export type Skill = "Reading" | "Listening" | "Writing" | "Speaking" | "Placement";

export interface Attempt {
  id: string;
  examId?: string;
  hasExplicitSkill?: boolean;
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
  provisional?: boolean;
  attemptId: string;
  examId?: string;
  level: string;
  band: number;
}
