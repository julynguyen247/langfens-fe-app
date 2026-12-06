import { apisCourse } from "../utils/api.customize";

export async function getCourses(opts?: { category?: string; level?: string; status?: string; page?: number; pageSize?: number }) {
  const res = await apisCourse.get("/getpublishedcourse/", {
    params: opts,
  });
  return res;
}

export async function getCourseBySlug(slug: string) {
  const res = await apisCourse.get(`/getbyslug/${slug}`);
  return res;
}

export async function getLessonsBySlug(slug: string) {
  const res = await apisCourse.get(`/getlessonbyslug/${slug}`);
  return res;
}

export async function getLessonById(lessonId: string) {
  const res = await apisCourse.get(`/lesson/${lessonId}`);
  return res;
}

export async function enrollCourse(courseId: string, userId: string) {
  const res = await apisCourse.post(`/${courseId}/${userId}:enroll`);
  return res;
}

export interface CourseProgressItem {
  courseId: string;
  slug: string;
  title: string;
  totalLessons: number;
  completedLessons: number;
  percent: number;
  completedLessonIds?: string[];
}

export function extractCourseProgressItems(res: unknown): CourseProgressItem[] {
  const outer =
    (res as { data?: { data?: unknown } })?.data?.data ??
    (res as { data?: unknown })?.data ??
    res;
  const list =
    (outer as { courses?: unknown; items?: unknown })?.courses ??
    (outer as { items?: unknown })?.items ??
    outer;
  return Array.isArray(list) ? (list as CourseProgressItem[]) : [];
}

export async function getMyCourseProgress(userId: string) {
  const res = await apisCourse.post(`/${userId}/progress`);
  return res;
}

export async function completeLesson(userId: string, lessonId: string) {
  const res = await apisCourse.post(`/${userId}/${lessonId}:complete`);
  return res;
}
