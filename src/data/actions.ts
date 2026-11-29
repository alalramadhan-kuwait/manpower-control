// Action Tracker data (owner, 29 Nov 2026). Private to the signed-in person (database rule). Equipment is picked from
// the unit's equipment list (the P&ID lineup, read-only), by tag or name.
import type { Action, ActionNote, ActionStatus } from '@/core/unit/actions';
import { supabase } from './supabase';

const COLS = 'id,body,person,department,equipment_tag,ref,due_on,remind_at,status,comment,completed_at,created_at,updated_at';
interface Row { id: string; body: string; person: string | null; department: string | null; equipment_tag: string | null; ref: string | null; due_on: string | null; remind_at: string | null;
  status: ActionStatus; comment: string | null; completed_at: string | null; created_at: string; updated_at: string }
const toAction = (r: Row): Action => ({ id: r.id, body: r.body, person: r.person, department: r.department, equipmentTag: r.equipment_tag, ref: r.ref, dueOn: r.due_on, remindAt: r.remind_at,
  status: r.status, comment: r.comment, completedAt: r.completed_at, createdAt: r.created_at, updatedAt: r.updated_at });
export type ActionFields = Partial<Pick<Action, 'body' | 'person' | 'department' | 'equipmentTag' | 'ref' | 'dueOn' | 'remindAt' | 'status' | 'comment'>>;
const toRow = (f: ActionFields) => {
  const r: Record<string, unknown> = {};
  const txt = (v: string | null | undefined) => (v == null ? null : v.trim() || null);
  if ('body' in f) r.body = f.body?.trim(); if ('person' in f) r.person = txt(f.person); if ('department' in f) r.department = txt(f.department);
  if ('equipmentTag' in f) r.equipment_tag = txt(f.equipmentTag); if ('ref' in f) r.ref = txt(f.ref); if ('comment' in f) r.comment = txt(f.comment);
  if ('dueOn' in f) r.due_on = f.dueOn || null; if ('remindAt' in f) r.remind_at = f.remindAt || null; if ('status' in f) r.status = f.status;
  return r;
};

export async function fetchActions(): Promise<Action[]> {
  const { data, error } = await supabase.from('action_items').select(COLS).order('created_at', { ascending: false }).limit(2000);
  if (error) throw error;
  return (data as Row[]).map(toAction);
}
export async function addAction(f: ActionFields): Promise<Action> {
  const { data, error } = await supabase.from('action_items').insert(toRow(f)).select(COLS).single();
  if (error) throw error;
  return toAction(data as Row);
}
export async function updateAction(id: string, f: ActionFields): Promise<Action> {
  const { data, error } = await supabase.from('action_items').update(toRow(f)).eq('id', id).select(COLS).single();
  if (error) throw error;
  return toAction(data as Row);
}
export async function fetchNotes(actionId: string): Promise<ActionNote[]> {
  const { data, error } = await supabase.from('action_notes').select('id,action_id,kind,body,created_at').eq('action_id', actionId).order('created_at', { ascending: false });
  if (error) throw error;
  return (data as { id: string; action_id: string; kind: ActionNote['kind']; body: string; created_at: string }[]).map((r) => ({ id: r.id, actionId: r.action_id, kind: r.kind, body: r.body, createdAt: r.created_at }));
}
export async function addNote(actionId: string, body: string): Promise<void> {
  const { error } = await supabase.from('action_notes').insert({ action_id: actionId, kind: 'note', body: body.trim() });
  if (error) throw error;
}

export interface EquipmentHit { tag: string; name: string }
/** Equipment by tag ("E-211" or "E-12-211") or name, from the unit's equipment list (not battery limits or headers). */
export async function searchEquipment(q: string): Promise<EquipmentHit[]> {
  const s = q.trim().replace(/[%,()]/g, '');
  if (s.length < 2) return [];
  const { data, error } = await supabase.from('lu_equipment').select('tag,plant_tag,name,service,type')
    .not('type', 'in', '("Battery limit","Header")').or(`tag.ilike.%${s}%,plant_tag.ilike.%${s}%,name.ilike.%${s}%,service.ilike.%${s}%`).limit(12);
  if (error) return [];
  return (data as { tag: string; plant_tag: string | null; name: string | null; service: string | null }[])
    .map((r) => ({ tag: r.plant_tag || r.tag, name: [r.name, r.service].filter(Boolean).join(' · ') }));
}
