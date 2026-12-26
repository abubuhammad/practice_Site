// Shared types for questions, forms and responses. Safe to import on the client.

export type QuestionType = "single" | "multi" | "yesno" | "order" | "match" | "dropdown" | "solution";

export type Choice = { id: string; text: string };

export type QuestionContent = {
  options?: Choice[]; // single, multi
  select?: number; // multi: how many to choose
  statements?: Choice[]; // yesno
  items?: Choice[]; // order: actions to pick from
  pick?: number; // order: how many actions belong in the answer area
  choices?: Choice[]; // match: values to drag
  targets?: Choice[]; // match: answer-area boxes
  template?: string; // dropdown: text with [[slotId]] markers
  slots?: Record<string, { options: string[] }>; // dropdown
  goal?: string; // solution: the problem statement shared by the set
  exhibit?: string; // optional code/exhibit block shown under the stem
};

export type Domain = { key: string; name: string; min: number; max: number };

export type SectionKind = "standard" | "solution" | "case";

export type FormSection = {
  kind: SectionKind;
  title: string;
  start: number; // global index of the first item
  end: number; // global index after the last item
  caseStudyId?: number;
};

export type Form = {
  items: number[]; // question ids in delivery order
  sections: FormSection[];
  shuffles: Record<string, string[]>; // question id -> display order of options/items/choices
};

export type Response =
  | string // single, solution
  | string[] // multi, order
  | Record<string, boolean> // yesno
  | Record<string, string>; // match, dropdown

/** A question as the candidate sees it: no answer key. */
export type PublicQuestion = {
  id: number;
  type: QuestionType;
  stem: string;
  content: QuestionContent;
  caseStudyId: number | null;
  points: number;
};

export type PublicCaseStudy = { id: number; title: string; tabs: { title: string; body: string }[] };

export type DomainResult = { key: string; name: string; earned: number; possible: number; percent: number };

export type AttemptResult = {
  score: number;
  passed: boolean;
  earned: number;
  possible: number;
  answered: number;
  total: number;
  domains: DomainResult[];
  expired: boolean;
};
