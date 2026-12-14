import React, { useState } from 'react';
import {
  MapPin,
  Plus,
  Edit2,
  Trash2,
  GitMerge,
  ExternalLink,
  Check,
  X,
} from 'lucide-react';
import { apiFetch } from '../api';

export default function LocationsManagerView({
  locations = [],
  unassigned = { component_count: 0, total_quantity: 0 },
  onRefresh,
  onFilterByLocation,
}) {
  const [newName, setNewName] = useState('');
  const [newNote, setNewNote] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [editNote, setEditNote] = useState('');
  const [mergingLoc, setMergingLoc] = useState(null);
  const [mergeTargetId, setMergeTargetId] = useState('');
  const [error, setError] = useState('');

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setError('');
    try {
      await apiFetch('/api/locations', {
        method: 'POST',
        body: JSON.stringify({ name: newName.trim(), note: newNote.trim() }),
      });
      setNewName('');
      setNewNote('');
      onRefresh();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSaveEdit = async (id) => {
    if (!editName.trim()) return;
    setError('');
    try {
      await apiFetch(`/api/locations/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ name: editName.trim(), note: editNote.trim() }),
      });
      setEditingId(null);
      onRefresh();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async (loc) => {
    const msg =
      loc.component_count > 0
        ? `库位「${loc.name}」下当前有 ${loc.component_count} 种元器件。删除该库位标签不会删除元器件本身（它们将变为“未分配库位”）。确定删除吗？`
        : `确定删除空库位标签「${loc.name}」吗？`;
    if (!window.confirm(msg)) return;
    try {
      await apiFetch(`/api/locations/${loc.id}`, { method: 'DELETE' });
      onRefresh();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleMerge = async () => {
    if (!mergingLoc || !mergeTargetId) return;
    try {
      await apiFetch(`/api/locations/${mergingLoc.id}/merge`, {
        method: 'POST',
        body: JSON.stringify({ target_location_id: Number(mergeTargetId) }),
      });
      setMergingLoc(null);
      setMergeTargetId('');
      onRefresh();
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div className="space-y-5">
      {/* 顶部说明与快速新建库位 */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
        <h2 className="text-base font-bold text-slate-900">
          自由库位标签管理
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          支持按你的桌面收纳习惯自定义任意名称（如：<code className="rounded bg-slate-100 px-1">0603阻容本</code>、<code className="rounded bg-slate-100 px-1">1号盒-A3</code>、<code className="rounded bg-slate-100 px-1">传感器抽屉</code>）。在此重命名后，所有关联元器件的库位会自动同步更新。
        </p>

        {error && (
          <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        <form
          onSubmit={handleCreate}
          className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center"
        >
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="输入新库位名称，如：1号元件盒-A区 / 0805电容本"
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
          <input
            type="text"
            value={newNote}
            onChange={(e) => setNewNote(e.target.value)}
            placeholder="备注说明（选填，如：书桌右侧蓝色零件柜）"
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <Plus className="w-4 h-4" />
            新建库位
          </button>
        </form>
      </div>

      {/* 库位卡片网格 */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {/* 未分配库位概览卡片 */}
        <div className="flex flex-col justify-between rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4">
          <div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-700">
                ⚠️ 暂未分配库位
              </span>
              <span className="rounded-full bg-slate-200 px-2.5 py-0.5 font-mono text-xs font-semibold text-slate-700">
                {unassigned.component_count} 种
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              刚入库还没放进元件盒的散件，共 {unassigned.total_quantity} 件
            </p>
          </div>
          <div className="mt-4 pt-2 border-t border-slate-200/70">
            <button
              type="button"
              onClick={() => onFilterByLocation('__unassigned__')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
            >
              筛选查看待归位器件 <ExternalLink className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* 自定义库位卡片 */}
        {locations.map((loc) => {
          const isEditing = editingId === loc.id;
          return (
            <div
              key={loc.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-2xs transition hover:border-indigo-300"
            >
              {isEditing ? (
                <div className="space-y-2.5">
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full rounded-lg border border-indigo-400 px-2.5 py-1.5 text-sm font-semibold focus:outline-none"
                    autoFocus
                  />
                  <input
                    type="text"
                    value={editNote}
                    onChange={(e) => setEditNote(e.target.value)}
                    placeholder="备注说明"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1 text-xs focus:outline-none"
                  />
                  <div className="flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs text-slate-500 hover:bg-slate-100"
                    >
                      <X className="w-3.5 h-3.5" /> 取消
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveEdit(loc.id)}
                      className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-700"
                    >
                      <Check className="w-3.5 h-3.5" /> 保存改名
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-4 h-4 text-emerald-600 shrink-0" />
                        <h3 className="text-sm font-bold text-slate-900">
                          {loc.name}
                        </h3>
                      </div>
                      <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-0.5 font-mono text-xs font-semibold text-emerald-700">
                        {loc.component_count} 种 · {loc.total_quantity} 件
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-500 min-h-[18px]">
                      {loc.note || '暂无位置备注'}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-2.5">
                    <button
                      type="button"
                      onClick={() => onFilterByLocation(String(loc.id))}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
                    >
                      查看盒内器件 <ExternalLink className="w-3 h-3" />
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(loc.id);
                          setEditName(loc.name);
                          setEditNote(loc.note || '');
                        }}
                        title="重命名或修改备注"
                        className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      {locations.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            setMergingLoc(loc);
                            const firstOther = locations.find((l) => l.id !== loc.id);
                            setMergeTargetId(firstOther ? String(firstOther.id) : '');
                          }}
                          title="将该库位下的所有器件合并到另一库位"
                          className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-amber-600"
                        >
                          <GitMerge className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDelete(loc)}
                        title="删除库位标签"
                        className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* 合并库位弹窗 */}
      {mergingLoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">
              合并库位标签
            </h3>
            <p className="mt-1.5 text-xs text-slate-600">
              将「<span className="font-semibold">{mergingLoc.name}</span>」下的{' '}
              {mergingLoc.component_count} 种元器件全部转移至目标库位，并删除原标签：
            </p>
            <select
              value={mergeTargetId}
              onChange={(e) => setMergeTargetId(e.target.value)}
              className="mt-3 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            >
              {locations
                .filter((l) => l.id !== mergingLoc.id)
                .map((l) => (
                  <option key={l.id} value={String(l.id)}>
                    {l.name} ({l.component_count} 种)
                  </option>
                ))}
            </select>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMergingLoc(null)}
                className="rounded-lg px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleMerge}
                className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                确认合并
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
