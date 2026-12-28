const PRESS_FEEDBACK_DELAY = 100;

export const afterPress = (handler: (() => void) | undefined) => {
  return handler && (() => void setTimeout(handler, PRESS_FEEDBACK_DELAY));
};
