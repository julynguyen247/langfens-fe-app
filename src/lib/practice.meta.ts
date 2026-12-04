export type GroupId = "writing" | "reading" | "listening" | "speaking";

export const GROUPS: Record<
  GroupId,
  { title: string; items: { id: string; label: string }[] }
> = {
  writing: {
    title: "Writing",
    items: [
      { id: "writing_part1", label: "Task 1" },
      { id: "writing_part2", label: "Task 2" },
    ],
  },
  reading: {
    title: "Reading",
    items: [{ id: "reading_full", label: "Full test" }],
  },
  listening: {
    title: "Listening",
    items: [{ id: "listening_full", label: "Full test" }],
  },
  speaking: {
    title: "Speaking",
    items: [
      { id: "speaking_part1", label: "Part 1" },
      { id: "speaking_part2", label: "Part 2" },
      { id: "speaking_part3", label: "Part 3" },
    ],
  },
};
