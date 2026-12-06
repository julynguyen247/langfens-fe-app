import { apisVocabulary } from "../utils/api.customize";

export async function createDeck(payload: {
  slug: string;
  title: string;
  descriptionMd: string;
  category: string;
  status: "draft" | "published" | "DRAFT" | "PUBLISHED";
  userId: string;
}) {
  const res = await apisVocabulary.post("/users/deck", payload);
  return res;
}

export async function updateDeck(
  deckId: string,
  payload: {
    slug?: string;
    title?: string;
    descriptionMd?: string;
    category?: string;
    status?: string;
  }
) {
  const res = await apisVocabulary.put(`/users/deck/${deckId}`, payload);
  return res;
}

export async function deleteDeck(deckId: string) {
  const res = await apisVocabulary.delete(`/users/deck/${deckId}`);
  return res;
}

export async function publishDeck(deckId: string) {
  const res = await apisVocabulary.post(`/users/deck/${deckId}/publish`);
  return res;
}

export async function createDeckCard(
  deckId: string,
  payload: {
    frontMd: string;
    backMd: string;
    hintMd?: string;
  }
) {
  const res = await apisVocabulary.post(`/users/deck/${deckId}/card`, payload);
  return res;
}

// Bulk create cards - single API call
export async function createBulkCards(
  deckId: string,
  cards: Array<{
    frontMd: string;
    backMd: string;
    hintMd?: string;
  }>
) {
  // Backend expects PascalCase: Cards, FrontMd, BackMd, HintMd
  const payload = {
    Cards: cards.map(c => ({
      FrontMd: c.frontMd,
      BackMd: c.backMd,
      HintMd: c.hintMd || null
    }))
  };
  const res = await apisVocabulary.post(`/users/deck/${deckId}/cards`, payload);
  return res;
}

export async function updateCard(
  cardId: string,
  payload: {
    frontMd: string;
    backMd: string;
    hintMd?: string;
  }
) {
  const res = await apisVocabulary.put(`/users/deck/card/${cardId}`, payload);
  return res;
}

export async function deleteCard(cardId: string) {
  const res = await apisVocabulary.delete(`/users/deck/card/${cardId}`);
  return res;
}

export async function getFlashcardProgress(userId: string) {
  const res = await apisVocabulary.get(`/users/${userId}/flashcard/progress`);
  return res;
}

export async function getOwnDecks(userId: string) {
  const res = await apisVocabulary.get(`/users/${userId}/own`);
  return res;
}

export async function getDeckCards(deckId: string) {
  const res = await apisVocabulary.get(`/decks/deck:${deckId}/cards`);
  return res;
}

export async function getDueFlashcards(userId: string, limit: number = 20) {
  const res = await apisVocabulary.get(`/users/${userId}/flashcard/due`, {
    params: { limit },
  });
  return res;
}

export async function reviewFlashcard(
  userId: string,
  cardId: string,
  grade: number
) {
  const res = await apisVocabulary.post(
    `/users/${userId}/flashcard/${cardId}/review`,
    {
      grade,
    }
  );
  return res;
}

export async function getPublicHandler(params?: {
  status?: string;
  category?: string;
  page?: number;
  pageSize?: number;
}) {
  const res = await apisVocabulary.get("/decks", {
    params: {
      status: params?.status ?? "",
      category: params?.category ?? "",
      page: params?.page ?? 1,
      pageSize: params?.pageSize ?? 10,
    },
  });
  return res;
}

export async function subscribeDeck(userId: string, deckId: string) {
  const res = await apisVocabulary.post(`/users/${userId}/subscribe/${deckId}`);
  return res;
}

export async function getUserSubscriptions(userId: string) {
  const res = await apisVocabulary.get(`/users/${userId}/subscribe`);
  return res;
}

export async function unsubscribeDeck(userId: string, deckId: string) {
  const res = await apisVocabulary.delete(`/users/${userId}/subscribe/${deckId}`);
  return res;
}

export async function extractVocabulary(passageText: string, maxWords: number = 10) {
  const res = await apisVocabulary.post("/vocabulary/extract", {
    passageText,
    maxWords,
  });
  return res.data;
}

export interface EnrichedWordResponse {
  word: string;
  definition: string;
  definitionVi: string;
  ipa: string;
  partOfSpeech: string;
  example: string;
  synonyms: string[];
  level: string;
}

export async function enrichWord(word: string): Promise<EnrichedWordResponse> {
  const res = await apisVocabulary.get("/vocabulary/enrich", {
    params: { word },
  });
  return (res.data?.data ?? res.data) as EnrichedWordResponse;
}

const QUICK_DECK_TITLE = "My Vocabulary";
const QUICK_DECK_SLUG = "my-vocabulary";

export async function saveWordToFlashcardDeck(
  userId: string,
  entry: {
    word: string;
    pos?: string;
    ipa?: string;
    definitionEn?: string;
    vietnameseTerms?: string[];
    example?: string;
  }
) {
  const decksRes = await getOwnDecks(userId);
  const rawDecks = (decksRes as { data?: { data?: unknown } })?.data?.data ?? (decksRes as { data?: unknown })?.data ?? [];
  const decks = Array.isArray(rawDecks) ? rawDecks : [];
  let deckId: string | undefined = (
    decks.find(
      (d: { slug?: string; title?: string; id?: string }) =>
        d.slug === QUICK_DECK_SLUG || d.title === QUICK_DECK_TITLE
    ) as { id?: string } | undefined
  )?.id;

  const normalizedWord = entry.word.trim().toLowerCase();
  if (deckId) {
    try {
      const existingRes = await getDeckCards(deckId);
      const rawCards = Array.isArray(existingRes?.data)
        ? existingRes.data
        : existingRes?.data?.data ?? [];
      const alreadyExists = (rawCards as Array<{ frontMd?: string }>).some((c) => {
        const front = (c.frontMd ?? "")
          .replace(/`[^`]*`/g, "")
          .replace(/[*_~#>]/g, "")
          .trim()
          .toLowerCase();
        return front === normalizedWord;
      });
      if (alreadyExists) {
        return { alreadyExists: true };
      }
    } catch {
      // Fall through and create if deck card lookup fails
    }
  } else {
    const createRes = await createDeck({
      slug: QUICK_DECK_SLUG,
      title: QUICK_DECK_TITLE,
      descriptionMd: "Personal vocabulary saved from dictionary lookups",
      category: "IELTS",
      status: "DRAFT",
      userId,
    });
    const created = (createRes as { data?: { data?: { id?: string }; id?: string } })?.data;
    deckId = created?.data?.id ?? created?.id;
  }

  if (!deckId) {
    throw new Error("Could not resolve flashcard deck");
  }

  const frontMd = entry.ipa
    ? `**${entry.word}** \`${entry.ipa}\``
    : `**${entry.word}**`;

  const backParts: string[] = [];
  if (entry.definitionEn?.trim()) backParts.push(entry.definitionEn.trim());
  if (entry.vietnameseTerms?.length) {
    backParts.push(`*${entry.vietnameseTerms.slice(0, 4).join(", ")}*`);
  }
  if (entry.example?.trim()) {
    backParts.push(`> "${entry.example.trim()}"`);
  }

  await createDeckCard(deckId, {
    frontMd,
    backMd: backParts.join("\n\n") || entry.word,
    hintMd: entry.pos?.trim() || undefined,
  });
  return { alreadyExists: false };
}
