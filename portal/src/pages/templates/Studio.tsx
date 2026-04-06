
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Editor } from "@monaco-editor/react";
import nunjucks from "nunjucks";
import api from "@/lib/api";
import {
  Plus,
  Save,
  Download,
  Trash2,
  Copy,
  RefreshCcw,
  FileUp,
  Type as TypeIcon,
  Pencil,
} from "lucide-react";

// ===== Types =====
export type TemplateVariable = {
  name: string;
  vtype?: "string" | "number" | "date" | "bool" | "object" | "array";
  type?: "string" | "number" | "date" | "bool" | "object" | "array";
  description?: string | null;
  required?: boolean;
  example?: string | null;
};

export type TemplateItem = {
  id: number;
  name: string;
  html_content: string;
  meta_json?: Record<string, any> | null;
  created_at: string;
  updated_at: string;
  variables: TemplateVariable[];
};

// ===== Helpers =====
const A4Shell = (html: string, marginMm = 10) => {
  return `<!doctype html><html><head><meta charset="utf-8"/>
<style>
 @page{ size:A4; margin:${marginMm}mm }
 html,body{padding:0;margin:0}
 body{ -webkit-print-color-adjust:exact; print-color-adjust:exact; background:#f3f3f3; font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif }
 .page{ width:210mm; min-height:297mm; margin:8px auto; background:#fff; box-shadow:0 1px 10px rgba(0,0,0,.12); padding:${marginMm}mm; box-sizing:border-box }
 @media print{ body{background:#fff} .page{margin:0; box-shadow:none; page-break-after:always} }
 .err{font-family:monospace;color:#fff;background:#c00;padding:16px}
</style></head><body><div class="page">${html}</div></body></html>`;
};

function coerceValueByType(strVal: string, t: string | undefined): any {
  const val = (strVal ?? "").toString();
  const type = t || "string";
  switch (type) {
    case "number": {
      const n = Number(val.replace(",", "."));
      return Number.isFinite(n) ? n : val;
    }
    case "bool": {
      const v = val.trim().toLowerCase();
      return ["1", "true", "yes", "y", "да", "on"].includes(v)
        ? true
        : ["0", "false", "no", "n", "нет", "off"].includes(v)
        ? false
        : !!val;
    }
    case "array":
    case "object": {
      try {
        return JSON.parse(val);
      } catch {
        return val;
      }
    }
    case "date":
      return val; // строкой; форматируйте прямо в шаблоне
    default:
      return val;
  }
}

const renderPreview = (src: string, vars: TemplateVariable[]) => {
  try {
    const ctx: Record<string, any> = {};
    for (const v of vars) {
      const key = (v.name || "").trim();
      if (!key) continue;
      const val = coerceValueByType(v.example ?? "", v.type || v.vtype || "string");
      ctx[key] = val;
    }
    return nunjucks.renderString(src, ctx);
  } catch (e: any) {
    return `<div class="err"><b>Ошибка шаблона:</b><br>${String(e)}</div>`;
  }
};

const useDebounced = (value: string, delay = 300) => {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return v;
};

// ===== VarsEditor =====
function VarsEditor({
  value,
  onChange,
}: {
  value: TemplateVariable[];
  onChange: (v: TemplateVariable[]) => void;
}) {
  const types: NonNullable<TemplateVariable["type"]>[] = [
    "string",
    "number",
    "date",
    "bool",
    "object",
    "array",
  ];

  const add = () =>
    onChange([
      ...value,
      {
        name: `var_${value.length + 1}`,
        type: "string",
        description: "",
        required: false,
        example: "",
      },
    ]);

  const del = (i: number) => onChange(value.filter((_, idx) => idx !== i));
  const upd = (i: number, patch: Partial<TemplateVariable>) =>
    onChange(value.map((v, idx) => (idx === i ? { ...v, ...patch } : v)));

  return (
    <div className="border rounded-2xl divide-y">
      <div className="p-2 flex justify-between items-center">
        <div className="text-sm text-gray-600">Всего: {value.length}</div>
        <button className="px-3 py-1.5 rounded-xl border" onClick={add}>
          <Plus className="w-4 h-4 inline" /> Добавить
        </button>
      </div>

      {value.map((v, i) => (
        <div key={i} className="p-3 grid grid-cols-12 gap-2 items-center">
          <input
            className="col-span-3 border rounded-lg px-2 py-1"
            placeholder="Имя"
            value={v.name || ""}
            onChange={(e) => upd(i, { name: e.target.value })}
          />

          <select
            className="col-span-2 border rounded-lg px-2 py-1"
            value={v.type || v.vtype || "string"}
            onChange={(e) => upd(i, { type: e.target.value as any })}
          >
            {types.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <input
            className="col-span-4 border rounded-lg px-2 py-1"
            placeholder="Описание"
            value={v.description || ""}
            onChange={(e) => upd(i, { description: e.target.value })}
          />

          <label className="col-span-1 flex gap-2 items-center text-sm">
            <input
              type="checkbox"
              checked={!!v.required}
              onChange={(e) => upd(i, { required: e.target.checked })}
            />
            обяз.
          </label>

          <input
            className="col-span-2 border rounded-lg px-2 py-1"
            placeholder="Пример (для предпросмотра)"
            value={v.example || ""}
            onChange={(e) => upd(i, { example: e.target.value })}
            title='Для object/array — JSON, например: {"name":"Иван"} или [{"name":"A"},{"name":"B"}]'
          />

          <div className="col-span-12 flex justify-end">
            <button className="text-sm text-red-600" onClick={() => del(i)}>
              Удалить
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

// ===== Main page =====
export default function TemplateStudio() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get("q") || "");
  const qDeb = useDebounced(q, 300);

  const [items, setItems] = useState<TemplateItem[]>([]);
  const [loading, setLoading] = useState(false);

  const [current, setCurrent] = useState<TemplateItem | null>(null);
  const [dirty, setDirty] = useState(false);

  const [name, setName] = useState("");
  const [htmlSrc, setHtmlSrc] = useState("");
  const [vars, setVars] = useState<TemplateVariable[]>([]);

  const iframeRef = useRef<HTMLIFrameElement>(null);

  // Load list
  useEffect(() => {
    const run = async () => {
      setLoading(true);
      try {
        const { data } = await api.get<TemplateItem[]>("/admin/templates", {
          params: qDeb ? { q: qDeb } : undefined,
        });
        setItems(data);
      } finally {
        setLoading(false);
      }
    };
    run();
    if (qDeb) {
      params.set("q", qDeb);
    } else {
      params.delete("q");
    }
    setParams(params, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qDeb]);

  const refreshList = async () => {
    const { data } = await api.get<TemplateItem[]>("/admin/templates", {
      params: qDeb ? { q: qDeb } : undefined,
    });
    setItems(data);
  };

  // Open item (details)
  const openItem = async (id: number) => {
    if (dirty && current && !confirm("У вас есть несохранённые изменения. Перейти без сохранения?")) return;
    const { data } = await api.get<TemplateItem>(`/admin/templates/${id}`);
    setCurrent(data);
    setName(data.name);
    setHtmlSrc(data.html_content || "");
    setVars((data.variables || []).map((v) => ({ ...v, type: v.vtype || v.type || "string" })));
    setDirty(false);
  };

  // Preview
  const previewHtml = useMemo(() => A4Shell(renderPreview(htmlSrc, vars)), [htmlSrc, vars]);
  useEffect(() => {
    if (iframeRef.current) {
      const doc = iframeRef.current.contentDocument;
      if (doc) {
        doc.open();
        doc.write(previewHtml);
        doc.close();
      }
    }
  }, [previewHtml]);

  // Warn on unload
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  // Actions
  const createNew = async () => {
    const nm = prompt("Название нового шаблона:", "Новый шаблон")?.trim();
    if (!nm) return;
    const payload = { name: nm, html_content: "<h1>Новый шаблон</h1>", variables: [], meta_json: {} };
    const { data } = await api.post<TemplateItem>("/admin/templates", payload);
    await refreshList();
    await openItem(data.id);
  };

  const removeCurrent = async () => {
    if (!current) return;
    if (!confirm(`Удалить шаблон «${current.name}» (ID ${current.id})?`)) return;
    await api.delete(`/admin/templates/${current.id}`);
    await refreshList();
    setCurrent(null);
    setName("");
    setHtmlSrc("");
    setVars([]);
    setDirty(false);
  };

  const save = async () => {
    if (!current) return;
    const payload = {
      name: name.trim() || current.name,
      html_content: htmlSrc,
      variables: vars.map((v) => ({
        name: v.name,
        vtype: v.type || v.vtype || "string",
        description: v.description,
        required: !!v.required,
        example: v.example,
      })),
      meta_json: current.meta_json || {},
    };
    const { data } = await api.put<TemplateItem>(`/admin/templates/${current.id}`, payload);
    setCurrent(data);
    setDirty(false);
    await refreshList();
  };

  const applyRenderAndSave = async () => {
    await save();
  };

  const exportPdf = async () => {
    if (!current) return;
    const resp = await api.post(`/admin/templates/${current.id}/render_pdf`, {}, { responseType: "blob" });
    const blob = new Blob([resp.data], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(name || current.name).replace(/\s+/g, "_")}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const duplicateClientSide = async () => {
    if (!current) return;
    const payload = {
      name: `Копия — ${name || current.name}`,
      html_content: htmlSrc,
      variables: vars.map((v) => ({
        name: v.name,
        vtype: v.type || "string",
        description: v.description,
        required: !!v.required,
        example: v.example,
      })),
      meta_json: current.meta_json || {},
    };
    const { data } = await api.post<TemplateItem>("/admin/templates", payload);
    await refreshList();
    await openItem(data.id);
  };

  const rename = async () => {
    if (!current) return;
    const nm = prompt("Новое имя:", name)?.trim();
    if (!nm) return;
    setName(nm);
    setDirty(true);
    await save();
  };

  const importHtml = async (file: File) => {
    const nm = prompt(
      "Название для импортируемого HTML:",
      file.name.replace(/\.(html|htm)$/i, "").trim()
    )?.trim();
    if (!nm) return;
    const text = await file.text();
    const payload = { name: nm, html_content: text, variables: [], meta_json: {} };
    await api.post("/admin/templates", payload);
    await refreshList();
  };

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Поиск по имени..."
          className="border rounded-xl px-3 py-2 w-[360px]"
        />
        <button className="px-3 py-2 rounded-xl border flex items-center gap-2" onClick={refreshList}>
          <RefreshCcw className="w-4 h-4" /> Обновить
        </button>
        <div className="flex-1" />
        <button className="px-3 py-2 rounded-xl border flex items-center gap-2" onClick={createNew}>
          <Plus className="w-4 h-4" /> Новый
        </button>
        <label className="px-3 py-2 rounded-xl border flex items-center gap-2 cursor-pointer">
          <FileUp className="w-4 h-4" /> Импорт HTML
          <input
            type="file"
            accept=".html,.htm"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) importHtml(f);
              e.currentTarget.value = "";
            }}
          />
        </label>
      </div>

      <div className="grid grid-cols-12 gap-4">
        {/* Sidebar list */}
        <div className="col-span-4 border rounded-2xl overflow-hidden">
          <div className="h-[640px] overflow-auto divide-y">
            {loading && <div className="p-3 text-sm text-gray-500">Загрузка…</div>}
            {!loading &&
              items
                .filter((it) => !qDeb || it.name.toLowerCase().includes(qDeb.toLowerCase()))
                .map((it) => (
                  <div
                    key={it.id}
                    className={`px-3 py-2 cursor-pointer hover:bg-gray-50 ${
                      current?.id === it.id ? "bg-gray-100" : ""
                    }`}
                    onClick={() => openItem(it.id)}
                  >
                    <div className="text-sm font-medium">{it.name}</div>
                    <div className="text-xs text-gray-500">
                      ID {it.id} • {new Date(it.updated_at).toLocaleString()}
                    </div>
                  </div>
                ))}
          </div>
        </div>

        {/* Editor + Preview */}
        <div className="col-span-8 space-y-3">
          {!current && <div className="text-gray-500">Выберите шаблон слева</div>}
          {current && (
            <>
              <div className="flex flex-wrap gap-2">
                <input
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setDirty(true);
                  }}
                  className="border rounded-xl px-3 py-2 min-w-[320px]"
                  placeholder="Название"
                />
                <button className="px-3 py-2 rounded-xl border flex items-center gap-2" onClick={save}>
                  <Save className="w-4 h-4" /> Сохранить
                </button>
                <button
                  className="px-3 py-2 rounded-xl border flex items-center gap-2"
                  onClick={applyRenderAndSave}
                >
                  <TypeIcon className="w-4 h-4" /> Применить
                </button>
                <button className="px-3 py-2 rounded-xl border flex items-center gap-2" onClick={exportPdf}>
                  <Download className="w-4 h-4" /> Экспорт PDF
                </button>
                <button
                  className="px-3 py-2 rounded-xl border flex items-center gap-2"
                  onClick={duplicateClientSide}
                >
                  <Copy className="w-4 h-4" /> Дублировать
                </button>
                <button className="px-3 py-2 rounded-xl border flex items-center gap-2" onClick={rename}>
                  <Pencil className="w-4 h-4" /> Переименовать
                </button>
                <button
                  className="px-3 py-2 rounded-xl border flex items-center gap-2 text-red-600 border-red-300"
                  onClick={removeCurrent}
                >
                  <Trash2 className="w-4 h-4" /> Удалить
                </button>
              </div>

              <div className="grid grid-cols-12 gap-4">
                {/* HTML editor */}
                <div className="col-span-6">
                  <div className="text-sm font-medium mb-2">HTML‑шаблон</div>
                  <div className="border rounded-2xl overflow-hidden">
                    <Editor
                      height="360px"
                      defaultLanguage="html"
                      value={htmlSrc}
                      onChange={(v) => {
                        setHtmlSrc(v || "");
                        setDirty(true);
                      }}
                      options={{
                        minimap: { enabled: false },
                        fontSize: 13,
                      }}
                    />
                  </div>

                  {/* Variables */}
                  <div className="mt-4">
                    <div className="text-sm font-medium mb-2">Переменные</div>
                    <VarsEditor
                      value={vars}
                      onChange={(v) => {
                        setVars(v);
                        setDirty(true);
                      }}
                    />
                  </div>
                </div>

                {/* Preview */}
                <div className="col-span-6">
                  <div className="text-sm font-medium mb-2">Предпросмотр</div>
                  <div className="border rounded-2xl overflow-hidden">
                    <iframe ref={iframeRef} title="preview" className="w-full h-[640px] bg-white" />
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
