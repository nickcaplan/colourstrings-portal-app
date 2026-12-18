export type AdmissionStage = 'new' | 'waiting' | 'trial-invited' | 'trial-attended' | 'offered' | 'terms-received' | 'finance-handoff' | 'ready' | 'enrolled' | 'closed' | 'withdrawn';
export type AdmissionMessage = 'trial' | 'offer' | 'terms';
export type AdmissionAction = AdmissionMessage | 'wait' | 'attended' | 'did-not-attend' | 'receive-terms' | 'handoff' | 'ready' | 'enrol' | 'close' | 'withdraw';
export interface AdmissionState { stage: AdmissionStage; events: readonly AdmissionAction[] }
const open = ['new','waiting','trial-invited','trial-attended','offered','terms-received','finance-handoff','ready'] as const;
const rules: Record<AdmissionAction, {from: readonly AdmissionStage[]; to?: AdmissionStage}> = {
  trial: {from:['new','waiting'],to:'trial-invited'},
  attended: {from:['trial-invited'],to:'trial-attended'},
  'did-not-attend': {from:['trial-invited'],to:'waiting'},
  offer: {from:['new','waiting','trial-attended'],to:'offered'},
  terms: {from:['offered']},
  'receive-terms': {from:['offered'],to:'terms-received'},
  handoff: {from:['terms-received'],to:'finance-handoff'},
  ready: {from:['finance-handoff'],to:'ready'},
  enrol: {from:['ready'],to:'enrolled'},
  wait: {from:['new','trial-attended','offered'],to:'waiting'},
  close: {from:open,to:'closed'},
  withdraw: {from:open,to:'withdrawn'},
};
export function availableAdmissionActions(state: AdmissionState): AdmissionAction[] {
  return (Object.keys(rules) as AdmissionAction[]).filter(a => rules[a].from.includes(state.stage));
}
export function applyAdmissionAction(state: AdmissionState, action: AdmissionAction): AdmissionState {
  const rule = rules[action];
  if (!rule || !rule.from.includes(state.stage)) throw new Error('This action is not available at the current stage.');
  return {stage:rule.to ?? state.stage,events:[...state.events,action]};
}
