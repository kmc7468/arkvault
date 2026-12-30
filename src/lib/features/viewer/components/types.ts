// Actions available for the current slide
export interface SlideActions {
  onCacheClick?: () => void;
  onConvertClick?: () => void;
  onDownloadClick?: () => void;
  onThumbnailClick?: () => void;
}

export interface SlideProps {
  footerHeight: number;
  isActive: boolean;
  isChromeVisible: boolean;
  isInfoOpen: boolean;
  isLoadable: boolean;
  isNear: boolean;
  onActionsChange: (actions: SlideActions) => void;
  onDragDown: (offset: number) => void;
  onDragEnd: (velocity: number) => void;
  onPlayingChange: (isPlaying: boolean) => void;
  onSceneCapture: (thumbnail: Blob) => void;
  onSettled: () => void;
  onSwipeDown: (offset: number, velocity: number) => void;
  onSwipeUp: () => void;
  onTap: () => void;
}
