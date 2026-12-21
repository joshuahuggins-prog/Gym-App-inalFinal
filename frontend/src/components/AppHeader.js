// src/components/AppHeader.js
import React from "react";
import { RotateCcw } from "lucide-react";
import { useScreenFlip } from "../App";

export default function AppHeader({
  title,
  subtitle,
  rightIconSrc,
  actions,
  children,
}) {
  const { flipped, toggleFlip } = useScreenFlip();

  return (
    <>
      <div className="app-header-wrap">
        <div className="app-header-bar">
          <div className="flex items-center justify-start">
            <button
              type="button"
              onClick={toggleFlip}
              title={flipped ? "Unflip screen" : "Flip screen"}
              aria-label={flipped ? "Unflip screen" : "Flip screen"}
              className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors ${
                flipped
                  ? "bg-white/15 text-white"
                  : "text-white/70 hover:bg-white/10 hover:text-white active:bg-white/20"
              }`}
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>

          <div className="app-header-center">
            <div className="app-header-title">{title}</div>
            {subtitle ? (
              <div className="app-header-subtitle">{subtitle}</div>
            ) : null}
          </div>

          <div className="app-header-right">
            {rightIconSrc ? (
              <img
                src={rightIconSrc}
                alt=""
                className="app-header-icon"
              />
            ) : null}
          </div>
        </div>

        {actions ? <div className="app-header-actions">{actions}</div> : null}
      </div>

      <div className="page-content-with-header">{children}</div>
    </>
  );
}
