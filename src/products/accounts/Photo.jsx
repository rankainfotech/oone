import React, { useRef, useState } from "react";
import { Camera, Upload, User } from "lucide-react";

/** Shrinks a picture to a small, clear JPEG so profiles stay light. */
export function compressPhoto(file, max = 320, quality = 0.75) {
  return new Promise((resolve, reject) => {
    if (!file || !String(file.type).startsWith("image/")) { reject(new Error("Please choose a picture.")); return; }
    if (file.size > 15 * 1024 * 1024) { reject(new Error("That picture is larger than 15 MB.")); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, max / img.width, max / img.height);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale)); canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d"); ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = () => reject(new Error("That picture could not be read."));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error("That file could not be read."));
    reader.readAsDataURL(file);
  });
}

/** A profile photograph: take one with the device camera, or upload an existing one. */
export function ProfilePhoto({ value, onChange, label = "Photograph" }) {
  const cam = useRef(null), up = useRef(null);
  const [err, setErr] = useState("");
  const pick = async (e) => {
    const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
    try { setErr(""); onChange(await compressPhoto(f)); } catch (x) { setErr(x.message); }
  };
  return (
    <div>
      <label className="text-xs font-medium text-gray-500 block mb-1.5">{label}</label>
      <div className="flex items-center gap-3">
        <div className="w-20 h-20 rounded-full bg-gray-100 border border-gray-200 overflow-hidden flex items-center justify-center shrink-0">
          {value ? <img alt={label} src={value} className="w-full h-full object-cover" /> : <User size={30} className="text-gray-300" />}
        </div>
        <div className="space-y-1.5">
          <input ref={cam} type="file" accept="image/*" capture="user" aria-label={`${label} camera`} className="hidden" onChange={pick} />
          <input ref={up} type="file" accept="image/*" aria-label={`${label} file`} className="hidden" onChange={pick} />
          <button type="button" onClick={() => cam.current?.click()} className="text-xs border border-gray-300 rounded px-3 py-1.5 hover:border-black flex items-center gap-1.5"><Camera size={13} /> Take photo</button>
          <button type="button" onClick={() => up.current?.click()} className="text-xs border border-gray-300 rounded px-3 py-1.5 hover:border-black flex items-center gap-1.5"><Upload size={13} /> {value ? "Change photo" : "Upload photo"}</button>
          {value && <button type="button" onClick={() => onChange("")} className="text-xs text-red-600 block">Remove photo</button>}
        </div>
      </div>
      {err && <p role="alert" className="text-[11px] text-red-600 mt-1">{err}</p>}
    </div>
  );
}
