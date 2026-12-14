import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Save,
  ShieldCheck,
  Download,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { apiFetch, downloadFile } from '../api';

export default function SettingsView({ onPasswordUpdated }) {
  const [llm, setLlm] = useState({
    base_url: '',
    api_key: '',
    model: '',
    has_api_key: false,
    masked_api_key: '',
    presets: [],
  });
  const [llmMsg, setLlmMsg] = useState({ type: '', text: '' });
  const [savingLlm, setSavingLlm] = useState(false);
  const [testingLlm, setTestingLlm] = useState(false);

  const [pwdForm, setPwdForm] = useState({
    current_password: '',
    new_password: '',
    confirm_password: '',
  });
  const [pwdMsg, setPwdMsg] = useState({ type: '', text: '' });
  const [savingPwd, setSavingPwd] = useState(false);

  useEffect(() => {
    apiFetch('/api/settings/llm')
      .then((res) =>
        setLlm({
          base_url: res.base_url || '',
          api_key: '',
          model: res.model || '',
          has_api_key: res.has_api_key,
          masked_api_key: res.masked_api_key || '',
          presets: res.presets || [],
        })
      )
      .catch(() => {});
  }, []);

  const handleSaveLlm = async (e) => {
    e.preventDefault();
    setSavingLlm(true);
    setLlmMsg({ type: '', text: '' });
    try {
      const res = await apiFetch('/api/settings/llm', {
        method: 'PUT',
        body: JSON.stringify({
          base_url: llm.base_url,
          api_key: llm.api_key,
          model: llm.model,
        }),
      });
      setLlm((prev) => ({
        ...prev,
        api_key: '',
        has_api_key: res.has_api_key,
        masked_api_key: res.masked_api_key,
      }));
      setLlmMsg({ type: 'ok', text: '多模态大模型配置已安全保存至服务器后端' });
    } catch (err) {
      setLlmMsg({ type: 'err', text: err.message });
    } finally {
      setSavingLlm(false);
    }
  };

  const handleTestLlm = async () => {
    setTestingLlm(true);
    setLlmMsg({ type: '', text: '' });
    try {
      const res = await apiFetch('/api/settings/llm/test', { method: 'POST' });
      setLlmMsg({
        type: 'ok',
        text: `接口连通测试成功！模型响应：${res.reply}`,
      });
    } catch (err) {
      setLlmMsg({ type: 'err', text: err.message });
    } finally {
      setTestingLlm(false);
    }
  };

  const handleChangePwd = async (e) => {
    e.preventDefault();
    if (pwdForm.new_password !== pwdForm.confirm_password) {
      setPwdMsg({ type: 'err', text: '两次输入的新密码不一致' });
      return;
    }
    setSavingPwd(true);
    setPwdMsg({ type: '', text: '' });
    try {
      await apiFetch('/api/auth/password', {
        method: 'POST',
        body: JSON.stringify({
          current_password: pwdForm.current_password,
          new_password: pwdForm.new_password,
        }),
      });
      setPwdForm({ current_password: '', new_password: '', confirm_password: '' });
      setPwdMsg({ type: 'ok', text: '管理员密码已更新！公网访问安全性已加固' });
      onPasswordUpdated?.();
    } catch (err) {
      setPwdMsg({ type: 'err', text: err.message });
    } finally {
      setSavingPwd(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {/* 多模态视觉大模型配置 */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex items-center gap-2.5">
          <div className="rounded-lg bg-indigo-50 p-2 text-indigo-600">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              多模态视觉大模型 API 配置（用于立创/淘宝订单截图解析）
            </h2>
            <p className="text-xs text-slate-500">
              密钥加密保存在云服务器后端，不会暴露在前端网页中。支持任意兼容 OpenAI Chat Completions 视觉格式的服务商。
            </p>
          </div>
        </div>

        {/* 一键预设胶囊 */}
        {llm.presets.length > 0 && (
          <div className="mt-4">
            <span className="block text-xs font-semibold text-slate-600 mb-1.5">
              常用视觉大模型一键填充预设：
            </span>
            <div className="flex flex-wrap gap-2">
              {llm.presets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() =>
                    setLlm((prev) => ({
                      ...prev,
                      base_url: p.base_url,
                      model: p.model,
                    }))
                  }
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-indigo-400 hover:bg-indigo-50 hover:text-indigo-700"
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {llmMsg.text && (
          <div
            className={`mt-4 rounded-lg border px-4 py-2.5 text-xs font-medium ${
              llmMsg.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-rose-200 bg-rose-50 text-rose-700'
            }`}
          >
            {llmMsg.text}
          </div>
        )}

        <form onSubmit={handleSaveLlm} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                API Base URL
              </label>
              <input
                type="text"
                value={llm.base_url}
                onChange={(e) => setLlm({ ...llm, base_url: e.target.value })}
                placeholder="https://dashscope.aliyuncs.com/compatible-mode/v1"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                视觉模型名称 (Model)
              </label>
              <input
                type="text"
                value={llm.model}
                onChange={(e) => setLlm({ ...llm, model: e.target.value })}
                placeholder="如: qwen-vl-max / gemini-2.5-flash / gpt-4o"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-700">
              <span>API Key</span>
              {llm.has_api_key && (
                <span className="text-emerald-600 font-mono">
                  当前已保存密钥: {llm.masked_api_key}
                </span>
              )}
            </label>
            <input
              type="password"
              value={llm.api_key}
              onChange={(e) => setLlm({ ...llm, api_key: e.target.value })}
              placeholder={
                llm.has_api_key
                  ? '已配置密钥，留空则保持原密钥不变，输入新值则覆盖'
                  : '请输入 sk-... 密钥'
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-1">
            <button
              type="button"
              disabled={testingLlm}
              onClick={handleTestLlm}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {testingLlm ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              测试已保存连接
            </button>
            <button
              type="submit"
              disabled={savingLlm}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              保存 API 配置
            </button>
          </div>
        </form>
      </div>

      {/* 公网登录密码修改 */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex items-center gap-2.5">
          <div className="rounded-lg bg-emerald-50 p-2 text-emerald-600">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              云服务器访问密码设置
            </h2>
            <p className="text-xs text-slate-500">
              部署到公网后，建议立即将默认初始密码（admin123）修改为强密码。
            </p>
          </div>
        </div>

        {pwdMsg.text && (
          <div
            className={`mt-4 rounded-lg border px-4 py-2.5 text-xs font-medium ${
              pwdMsg.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-rose-200 bg-rose-50 text-rose-700'
            }`}
          >
            {pwdMsg.text}
          </div>
        )}

        <form
          onSubmit={handleChangePwd}
          className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3"
        >
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              当前密码
            </label>
            <input
              type="password"
              required
              value={pwdForm.current_password}
              onChange={(e) =>
                setPwdForm({ ...pwdForm, current_password: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              新密码（至少 6 位）
            </label>
            <input
              type="password"
              required
              value={pwdForm.new_password}
              onChange={(e) =>
                setPwdForm({ ...pwdForm, new_password: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              确认新密码
            </label>
            <input
              type="password"
              required
              value={pwdForm.confirm_password}
              onChange={(e) =>
                setPwdForm({ ...pwdForm, confirm_password: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div className="sm:col-span-3 flex justify-end">
            <button
              type="submit"
              disabled={savingPwd}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              更新访问密码
            </button>
          </div>
        </form>
      </div>

      {/* 数据备份导出 */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-2xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-bold text-slate-900">全量库存数据导出备份</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            除直接备份服务器 <code className="rounded bg-slate-100 px-1">./data/partbox.db</code> 文件外，也可随时下载表格或 JSON 存档
          </p>
        </div>
        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={() =>
              downloadFile('/api/components/export/csv', 'partbox_inventory.csv')
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" />
            导出 Excel CSV
          </button>
          <button
            type="button"
            onClick={() =>
              downloadFile('/api/components/export/json', 'partbox_backup.json')
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" />
            导出 JSON 备份
          </button>
        </div>
      </div>
    </div>
  );
}
