"use client";

import { useState } from "react";
import { appInputStyle } from "@/components/ui/AppPrimitives";
import { APP_SHELL } from "@/lib/theme";
import { DEFAULT_COMMUNITY_NOTICE } from "@/lib/community-notice";

export function EventCommunityNotice() {
  const [enabled, setEnabled] = useState(false);

  return (
    <div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "16px",
        }}
      >
        <span>
          <span style={{ display: "block", fontSize: "14px", fontWeight: 600 }}>
            Mostrar un aviso antes de pedir los datos
          </span>
          <span
            style={{
              display: "block",
              marginTop: "4px",
              fontSize: "12px",
              color: APP_SHELL.textMuted,
              lineHeight: 1.45,
            }}
          >
            Úsalo cuando la inscripción está abierta, pero el encuentro es solo para la comunidad.
          </span>
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Mostrar un aviso antes de pedir los datos"
          onClick={() => setEnabled((value) => !value)}
          style={{
            width: "44px",
            height: "24px",
            borderRadius: "100px",
            cursor: "pointer",
            background: enabled ? APP_SHELL.accent : "rgba(255,255,255,0.06)",
            border: "1px solid rgba(255,255,255,0.14)",
            position: "relative",
            flexShrink: 0,
            padding: 0,
          }}
        >
          <span
            style={{
              position: "absolute",
              top: "2px",
              left: enabled ? "22px" : "2px",
              width: "18px",
              height: "18px",
              borderRadius: "50%",
              background: enabled ? "#fff" : "rgba(240,237,232,0.7)",
            }}
          />
        </button>
        {enabled ? <input type="hidden" name="communityNoticeEnabled" value="on" /> : null}
      </div>
      {enabled && (
        <textarea
          name="communityNotice"
          required
          rows={4}
          defaultValue={DEFAULT_COMMUNITY_NOTICE}
          aria-label="Texto del aviso"
          style={{
            ...appInputStyle,
            width: "100%",
            marginTop: "14px",
            resize: "vertical",
            appearance: "none",
            backgroundColor: "rgba(255, 255, 255, 0.06)",
            border: "1px solid rgba(255, 255, 255, 0.14)",
            borderRadius: "10px",
          }}
        />
      )}
    </div>
  );
}
