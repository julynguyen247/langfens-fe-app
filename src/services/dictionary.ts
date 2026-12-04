import { apisDictionary } from "../utils/api.customize";

function unwrapDictionaryPayload(raw: any): any {
  if (raw && typeof raw === "object" && "isSuccess" in raw && "data" in raw) {
    return raw.data;
  }
  return raw?.data ?? raw;
}

export async function suggestDictionary(word: string, pos?: string) {
  const res = await apisDictionary.get("/dictionary/suggest", {
    params: {
      word,
      pos,
    },
  });
  return unwrapDictionaryPayload(res.data);
}

export async function getDictionaryDetails(id: number) {
  const res = await apisDictionary.get(`/dictionary/details/${id}`);
  return unwrapDictionaryPayload(res.data);
}

export async function lookupDictionary(word: string) {
  const res = await apisDictionary.get("/dictionary/lookup", {
    params: { word },
  });
  const payload = unwrapDictionaryPayload(res.data);
  return payload;
}
