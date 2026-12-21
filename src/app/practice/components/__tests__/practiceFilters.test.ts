import { describe, expect, it } from "vitest";
import {
  buildPracticeUrl,
  classifyPracticeItem,
  matchesSourceFilter,
  parsePracticeSearchParams,
  resolveMediaUrl,
  resolveTopicCoverUrl,
} from "../practiceFilters";

describe("practiceFilters — API-first IELTS catalog classification & URLs", () => {
  it("prioritizes explicit API examMode, partNumber, unitLabel, track and sourceName over heuristics", () => {
    const cls = classifyPracticeItem(
      {
        title: "Ancient Water Harvesting and Qanat Engineering",
        slug: "ielts-reading-ancient-water-harvesting",
        level: "B2",
        durationMin: 20,
        examMode: "SINGLE",
        partNumber: 1,
        unitLabel: "Passage 1",
        track: "ACADEMIC",
        sourceName: "Cambridge IELTS",
      },
      "reading"
    );

    expect(cls.isFullTest).toBe(false);
    expect(cls.partNumber).toBe(1);
    expect(cls.track).toBe("ACADEMIC");
    expect(cls.sourceName).toBe("Cambridge IELTS");
    expect(cls.unitBadge.label).toBe("Passage 1");
  });

  it("formats Full Test badge with passage/section counts when provided by API", () => {
    const readingFull = classifyPracticeItem(
      {
        title: "IELTS Academic Reading Practice Test 1",
        slug: "ielts-academic-reading-complete-40q",
        examMode: "FULL",
        passages: 3,
        totalQuestions: 40,
      },
      "reading"
    );
    expect(readingFull.isFullTest).toBe(true);
    expect(readingFull.partNumber).toBeNull();
    expect(readingFull.unitBadge.label).toBe("Full Test · 3 Passages");

    const listeningFull = classifyPracticeItem(
      {
        title: "Listening Full Mock 1",
        slug: "ielts-listening-full-1",
        examMode: "FULL",
        sections: 4,
      },
      "listening"
    );
    expect(listeningFull.isFullTest).toBe(true);
    expect(listeningFull.unitBadge.label).toBe("Full Test · 4 Sections");
  });

  it("round-trips source, mode, part, track and question types through URL search params", () => {
    const url = buildPracticeUrl("reading", {
      mode: "single",
      part: "2",
      track: "ACADEMIC",
      source: "Cambridge IELTS",
      types: ["TRUE_FALSE_NOT_GIVEN", "SUMMARY_COMPLETION"],
    });
    expect(url).toContain("mode=single");
    expect(url).toContain("part=2");
    expect(url).toContain("track=ACADEMIC");
    expect(url).toContain("source=Cambridge+IELTS");

    const parsed = parsePracticeSearchParams(
      new URLSearchParams(url.split("?")[1]),
      "reading"
    );
    expect(parsed).toEqual({
      mode: "single",
      part: "2",
      track: "ACADEMIC",
      source: "Cambridge IELTS",
      types: ["TRUE_FALSE_NOT_GIVEN", "SUMMARY_COMPLETION"],
    });
    expect(matchesSourceFilter("Cambridge IELTS", "cambridge-ielts")).toBe(true);
    expect(matchesSourceFilter("Langfens Original", "Cambridge IELTS")).toBe(false);
  });

  it("resolves topic-matched /uploads/exam-covers/*.svg when imageUrl is null and preserves explicit URLs", () => {
    const preserved = resolveTopicCoverUrl(
      {
        imageUrl: "https://res.cloudinary.com/demo/image/upload/custom.png",
        title: "Mycorrhizal Networks",
      },
      "reading"
    );
    expect(preserved).toBe("https://res.cloudinary.com/demo/image/upload/custom.png");

    const forest = resolveTopicCoverUrl(
      {
        imageUrl: null,
        title: "Mycorrhizal Networks and Underground Forest Communication",
      },
      "reading"
    );
    expect(forest.endsWith("/uploads/exam-covers/ecology-forest.svg")).toBe(true);

    const robotics = resolveTopicCoverUrl(
      {
        imageUrl: "",
        title: "Autonomous Swarm Robotics and Decentralized Consensus",
      },
      "reading"
    );
    expect(robotics.endsWith("/uploads/exam-covers/robotics-tech.svg")).toBe(true);

    const writingTask1 = resolveTopicCoverUrl(
      { imageUrl: null, title: "Population Bar Chart", examType: 1 },
      "writing"
    );
    expect(writingTask1.endsWith("/uploads/exam-covers/writing-analytics.svg")).toBe(true);

    const speaking = resolveTopicCoverUrl(
      { imageUrl: null, title: "Hometown", examType: 1 },
      "speaking"
    );
    expect(speaking.endsWith("/uploads/exam-covers/speaking-dialogue.svg")).toBe(true);

    expect(resolveMediaUrl("https://example.com/a.png")).toBe("https://example.com/a.png");
    expect(resolveMediaUrl("")).toBeUndefined();
  });
});
