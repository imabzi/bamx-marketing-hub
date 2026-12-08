import { ExpandIcon, ResetIcon, ZoomInIcon, ZoomOutIcon } from './Icons';

interface ViewerToolbarProps {
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onReset: () => void;
  onFullscreen: () => void;
}

export function ViewerToolbar({ zoom, onZoomIn, onZoomOut, onReset, onFullscreen }: ViewerToolbarProps) {
  return (
    <div className="viewer-toolbar" role="toolbar" aria-label="Viewer controls">
      <button className="icon-button" type="button" onClick={onZoomOut} title="Zoom out" aria-label="Zoom out"><ZoomOutIcon /></button>
      <span className="zoom-label">{Math.round(zoom * 100)}%</span>
      <button className="icon-button" type="button" onClick={onZoomIn} title="Zoom in" aria-label="Zoom in"><ZoomInIcon /></button>
      <span className="toolbar-divider" aria-hidden="true" />
      <button className="icon-button" type="button" onClick={onReset} title="Reset zoom" aria-label="Reset zoom"><ResetIcon /></button>
      <button className="icon-button" type="button" onClick={onFullscreen} title="Fullscreen" aria-label="Toggle fullscreen"><ExpandIcon /></button>
    </div>
  );
}
