/** Only the authenticated edge handler binds p_user_id. Locale never affects entitlement. */
const LOCALES=new Set(['en','zh-CN','es','pt-BR','ja','de','fr']);
const QID=/^gq-[a-z0-9][a-z0-9-]{6,63}$/;
export function premiumActionRoute(data:Record<string,unknown>):{rpcName:string;args:Record<string,unknown>}|null{
 const localized=Object.prototype.hasOwnProperty.call(data,'locale');
 if(localized&&(typeof data.locale!=='string'||!LOCALES.has(data.locale)))return null;
 const keys=Object.keys(data).filter(k=>k!=='locale');
 let rpcName:string,args:Record<string,unknown>;
 if(data.action==='list'&&keys.length===1){rpcName='vq_general_premium_question_index_v1';args={p_limit:5};}
 else if(data.action==='get'&&keys.length===2&&typeof data.question_id==='string'&&QID.test(data.question_id)){
  rpcName='vq_general_premium_question_read_v1';args={p_question_id:data.question_id};
 }else if(data.action==='answer'&&keys.length===3&&typeof data.question_id==='string'&&QID.test(data.question_id)&&
  typeof data.selected_index==='number'&&Number.isInteger(data.selected_index)&&data.selected_index>=0&&data.selected_index<=3){
  rpcName='vq_general_premium_answer_check_v1';args={p_question_id:data.question_id,p_selected_index:data.selected_index};
 }else return null;
 if(localized){rpcName='vq_general_premium_localized_action_v1';args={p_action:data.action,p_locale:data.locale,...args};}
 return {rpcName,args};
}
