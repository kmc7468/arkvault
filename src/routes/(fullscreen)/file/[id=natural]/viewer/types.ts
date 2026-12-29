// Actions available for the current slide
export interface SlideActions {
  onConvertClick?: () => void;
  onDownloadClick?: () => void;
  onThumbnailClick?: () => void;
}

export interface SlideProps {
  isActive: boolean;
  isChromeVisible: boolean;
  isInfoOpen: boolean;
  isNear: boolean;
  isPreloadable: boolean;
  onActionsChange: (actions: SlideActions) => void;
  onPlayingChange: (isPlaying: boolean) => void;
  onSceneCapture: (thumbnail: Blob) => void;
  onSettled: () => void;
  onSwipeDown: () => void;
  onSwipeUp: () => void;
  onTap: () => void;
}
