import t from "../actionTypes";
import InitialStates from "../states";
const actions = {};

actions[t.setCancerCount] = (state, action) => {
  let counts = parseInt(action.count);
  return { ...state, counts: { ...state.counts, [action.cell]: isNaN(counts) ? null : counts } };
};

actions[t.mergeCancerCounts] = (state, action) => {
  return { ...state, counts: { ...action.values } };
};

actions[t.setCancerInfoFormValue] = (state, action) => {
  return { ...state, form: { ...state.form, [action.key]: action.value } };
};

actions[t.mergeCancerInfoFormValues] = (state, action) => {
  return { ...state, form: { ...action.values } };
};

const cancerInfoReducer = (state = InitialStates.cancerInfo, action = {}) =>
  actions[action.type] ? actions[action.type](state, action) : state;

export default cancerInfoReducer;
