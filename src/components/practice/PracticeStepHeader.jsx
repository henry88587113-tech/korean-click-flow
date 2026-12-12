import React from "react";

export default function PracticeStepHeader({ step, title }) {
  return (
    <div className="flex items-center gap-2">
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white">
        {step}
      </span>
      <h2 className="text-lg font-bold text-slate-800 md:text-xl">{title}</h2>
    </div>
  );
}