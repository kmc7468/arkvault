// Actions available for the current slide
export interface SlideActions {
  onConvertClick?: () => void;
  onDownloadClick?: () => void;
  onThumbnailClick?: () => void;
}

export interface SlideProps {
  footerHeight: number;
  isActive: boolean;
  isChromeVisible: boolean;
  isInfoOpen: boolean;
  isNear: boolean;
  isPreloadable: boolean;
  onActionsChange: (actions: SlideActions) => void;
  onDragDown: (offset: number) => void;
  onDragEnd: () => void;
  onPlayingChange: (isPlaying: boolean) => void;
  onSceneCapture: (thumbnail: Blob) => void;
  onSettled: () => void;
  onSwipeDown: (offset: number) => void;
  onSwipeUp: () => void;
  onTap: () => void;
}
