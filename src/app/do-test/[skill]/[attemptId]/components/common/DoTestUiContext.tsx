"use client";

import React, { createContext, useCallback, useContext, useMemo, useState } from "react";

export type TestFontSize = "sm" | "md" | "lg" | "xl";

export interface PendingQuestionJump {
  sectionId?: string;
  num: number;
  token: number;
}

interface DoTestUiContextValue {
  fontSize: TestFontSize;
  setFontSize: (size: TestFontSize) => void;
  showTimer: boolean;
  setShowTimer: (show: boolean) => void;
  notesOpen: boolean;
  setNotesOpen: (open: boolean) => void;
  notesVersion: number;
  bumpNotesVersion: () => void;
  activeQuestionNum: number | null;
  setActiveQuestionNum: (num: number | null) => void;
  headerTitle: string | null;
  setHeaderTitle: (title: string | null) => void;
  pendingJump: PendingQuestionJump | null;
  requestJump: (num: number, sectionId?: string) => void;
  clearPendingJump: () => void;
}

const DoTestUiContext = createContext<DoTestUiContextValue | null>(null);

export const FONT_SIZE_CLASS_MAP: Record<TestFontSize, string> = {
  sm: "text-[14px]",
  md: "text-[15px]",
  lg: "text-[16.5px]",
  xl: "text-[18px]",
};

export function DoTestUiProvider({ children }: { children: React.ReactNode }) {
  const [fontSize, setFontSize] = useState<TestFontSize>("md");
  const [showTimer, setShowTimer] = useState(true);
  const [notesOpen, setNotesOpen] = useState(false);
  const [notesVersion, setNotesVersion] = useState(0);
  const [activeQuestionNum, setActiveQuestionNum] = useState<number | null>(null);
  const [headerTitle, setHeaderTitle] = useState<string | null>(null);
  const [pendingJump, setPendingJump] = useState<PendingQuestionJump | null>(null);

  const bumpNotesVersion = useCallback(() => {
    setNotesVersion((v) => v + 1);
  }, []);

  const requestJump = useCallback((num: number, sectionId?: string) => {
    setActiveQuestionNum(num);
    setPendingJump({ num, sectionId, token: Date.now() + Math.random() });
  }, []);

  const clearPendingJump = useCallback(() => {
    setPendingJump(null);
  }, []);

  const value = useMemo(
    () => ({
      fontSize,
      setFontSize,
      showTimer,
      setShowTimer,
      notesOpen,
      setNotesOpen,
      notesVersion,
      bumpNotesVersion,
      activeQuestionNum,
      setActiveQuestionNum,
      headerTitle,
      setHeaderTitle,
      pendingJump,
      requestJump,
      clearPendingJump,
    }),
    [
      fontSize,
      showTimer,
      notesOpen,
      notesVersion,
      bumpNotesVersion,
      activeQuestionNum,
      headerTitle,
      pendingJump,
      requestJump,
      clearPendingJump,
    ]
  );

  return (
    <DoTestUiContext.Provider value={value}>{children}</DoTestUiContext.Provider>
  );
}

export function useDoTestUi() {
  return useContext(DoTestUiContext);
}
