// Plain-language descriptions of integrity events. Shared by server and client.
export const EVENT_LABELS: Record<string, string> = {
  tab_hidden: "Left the exam window (switched tab or app)",
  fullscreen_exit: "Exited full-screen mode",
  multi_screen: "A second display was detected",
  second_session: "The exam was opened in another window or device",
  window_blur: "The exam window lost focus",
  copy: "Tried to copy exam content",
  cut: "Tried to cut exam content",
  paste: "Tried to paste into the exam",
  context_menu: "Tried to open the right-click menu",
  print_screen: "Pressed Print Screen",
  devtools: "Tried to open developer tools",
  blocked_shortcut: "Used a blocked keyboard shortcut",
  idle: "No activity for an extended period",
  connection_gap: "Lost contact with the exam server",
  break_started: "Started a break",
  break_ended: "Returned from a break",
  exam_started: "Exam started",
  fullscreen_enter: "Entered full-screen mode",
};

export function eventLabel(kind: string) {
  return EVENT_LABELS[kind] ?? kind.replace(/_/g, " ");
}
