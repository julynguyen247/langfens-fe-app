import { apisExam } from "../utils/api.customize";

export type PublicExamQueryOptions = {
  category?: string;
  skill?: string;
  level?: string;
  questionTypes?: string;
  examMode?: string;
  partNumber?: number;
  track?: string;
  source?: string;
  search?: string;
};

export async function getPublicExams(
  page: number,
  pageSize: number,
  opts?: PublicExamQueryOptions
) {
  const res = await apisExam.get("/public/exam/getall", {
    params: {
      page,
      pageSize,
      category: opts?.category,
      skill: opts?.skill,
      level: opts?.level,
      questionTypes: opts?.questionTypes,
      examMode: opts?.examMode,
      partNumber: opts?.partNumber,
      track: opts?.track,
      source: opts?.source,
      search: opts?.search,
    },
  });
  return res;
}

export async function getQuestionTypes(skill?: string) {
  const res = await apisExam.get("/question-bank/types", {
    params: skill ? { skill } : undefined,
  });
  return res;
}

export async function getExamsByQuestionType(
  type?: string,
  page: number = 1,
  pageSize: number = 50,
  skill?: string
) {
  const res = await apisExam.get("/question-bank/exams", {
    params: { type, page, pageSize, ...(skill ? { skill } : {}) },
  });
  return res;
}
