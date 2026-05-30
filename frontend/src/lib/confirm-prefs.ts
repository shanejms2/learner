const SKIP_DELETE_QUESTION_KEY = "learner_skip_delete_question_confirm";
const SKIP_DELETE_TOPIC_KEY = "learner_skip_delete_topic_confirm";

export function shouldSkipDeleteQuestionConfirm(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(SKIP_DELETE_QUESTION_KEY) === "true";
}

export function setSkipDeleteQuestionConfirm(skip: boolean) {
  if (typeof window === "undefined") return;
  if (skip) {
    localStorage.setItem(SKIP_DELETE_QUESTION_KEY, "true");
  } else {
    localStorage.removeItem(SKIP_DELETE_QUESTION_KEY);
  }
}

export function shouldSkipDeleteTopicConfirm(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(SKIP_DELETE_TOPIC_KEY) === "true";
}

export function setSkipDeleteTopicConfirm(skip: boolean) {
  if (typeof window === "undefined") return;
  if (skip) {
    localStorage.setItem(SKIP_DELETE_TOPIC_KEY, "true");
  } else {
    localStorage.removeItem(SKIP_DELETE_TOPIC_KEY);
  }
}
