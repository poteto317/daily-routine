import version from "../../../../public/android-version.json";
import texts from "../locales/ja.json";

const guide = texts.androidGuide;

/** Android 版と同じ公開情報を使い、Web 版の更新操作とは分けて案内する。 */
export const AndroidGuide = () => (
  <details className="rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-700 dark:border-slate-300 dark:bg-white">
    <summary className="min-h-11 cursor-pointer rounded-xl px-4 py-3 font-semibold text-gray-900 marker:text-blue-700 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
      {guide.title}
      <span className="ms-2 inline-block rounded-md bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-800 tabular-nums">
        v{version.versionName}
      </span>
    </summary>
    <div className="space-y-3 border-t border-slate-200 p-4 leading-relaxed">
      <p>{guide.intro}</p>
      <ol className="list-decimal space-y-3 ps-5 marker:font-semibold marker:text-blue-700">
        {Object.entries(guide.steps).map(([id, step]) => (
          <li key={id}>
            <strong className="font-semibold text-gray-900">
              {step.title}
            </strong>
            <p>{step.body}</p>
            {"warning" in step && (
              <p className="mt-2 rounded-lg bg-amber-100 px-3 py-2 text-amber-950">
                {step.warning}
              </p>
            )}
          </li>
        ))}
      </ol>
    </div>
  </details>
);
