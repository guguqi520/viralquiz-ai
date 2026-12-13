import {object,PACKAGE,TOKEN,sha256} from "./policy.ts";
export const RTDN_PATH="/functions/v1/google-play-billing/rtdn";
export const RTDN_AUDIENCE="https://trfnodkchvztuomvvtkm.supabase.co"+RTDN_PATH;
export type Notification={subscription:string;id:string;eventAt:string;kind:"test"|"subscription"|"one_time"|"voided"|"manual_refund";token?:string;productId?:string;orderId?:string;notificationType?:number;digest:string;canonical:string};
const kinds=['subscriptionNotification','oneTimeProductNotification','voidedPurchaseNotification','pendingRefundReviewNotification','testNotification'];
export async function parseNotification(body:unknown,subscription:string,now:number):Promise<Notification>{
 if(!object(body)||body.subscription!==subscription||!object(body.message)||typeof body.message.messageId!=="string"||!/^\d{1,64}$/.test(body.message.messageId)||(body.message.message_id!=null&&body.message.message_id!==body.message.messageId)||typeof body.message.data!=="string"||body.message.data.length>32768||!/^[A-Za-z0-9+/]+={0,2}$/.test(body.message.data))throw Error("invalid_pubsub_envelope");
 const decoded=atob(body.message.data);if(btoa(decoded)!==body.message.data)throw Error("invalid_pubsub_encoding");
 const canonical=new TextDecoder("utf-8",{fatal:true}).decode(Uint8Array.from(decoded,x=>x.charCodeAt(0)));const n=JSON.parse(canonical);
 if(!object(n)||n.version!=="1.0"||n.packageName!==PACKAGE||typeof n.eventTimeMillis!=="string"||!/^\d{1,16}$/.test(n.eventTimeMillis))throw Error("invalid_notification_binding");const eventTime=Number(n.eventTimeMillis);
 if(!Number.isSafeInteger(eventTime)||eventTime<=0||eventTime>now+300000)throw Error("invalid_event_time");
 const present=kinds.filter(k=>Object.hasOwn(n,k));if(present.length!==1||!object(n[present[0]]))throw Error("ambiguous_notification");
 const name=present[0],v=n[name],base={subscription,id:body.message.messageId,eventAt:new Date(eventTime).toISOString(),canonical,digest:await sha256(canonical)};
 if(name==='testNotification'){if(v.version!=="1.0")throw Error("invalid_test_notification");return {...base,kind:"test"};}
 if(name==='pendingRefundReviewNotification'){if(v.version!=="1.0"||typeof v.orderId!=="string"||!/^GPA\.[A-Za-z0-9.-]{5,128}$/.test(v.orderId)||typeof v.pendingRefundToken!=="string"||!TOKEN.test(v.pendingRefundToken)||v.refundReason!==7)throw Error("invalid_refund_review");return {...base,kind:"manual_refund",orderId:v.orderId};}
 if(typeof v.purchaseToken!=="string"||!TOKEN.test(v.purchaseToken))throw Error("invalid_notification_token");
 if(name==='voidedPurchaseNotification'){if(typeof v.orderId!=="string"||!/^GPA\.[A-Za-z0-9.-]{5,128}$/.test(v.orderId)||![1,2].includes(v.productType)||![1,2].includes(v.refundType)||(v.productType===1&&v.refundType===2))throw Error("invalid_voided_notification");return {...base,kind:"voided",token:v.purchaseToken,orderId:v.orderId};}
 if(v.version!=="1.0")throw Error("invalid_notification_version");
 if(name==='oneTimeProductNotification'){if(!["general_pass_3d_google","general_remove_ads_google"].includes(v.sku)||![1,2].includes(v.notificationType))throw Error("unsupported_one_time_notification");return {...base,kind:"one_time",token:v.purchaseToken,productId:v.sku,notificationType:v.notificationType};}
 if(![1,2,3,4,5,6,7,8,9,10,11,12,13,17,18,19,20,21,22].includes(v.notificationType))throw Error("unsupported_subscription_notification");
 return {...base,kind:"subscription",token:v.purchaseToken,notificationType:v.notificationType};
}
