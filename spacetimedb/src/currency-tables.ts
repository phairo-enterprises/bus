import {table,t} from 'spacetimedb/server';

export const creatorCurrency=table({name:'creator_currency'},{
  id:t.string().primaryKey(),owner:t.string(),name:t.string(),objective:t.string(),printed:t.u64(),reserve:t.u64()
});
export const currencyReward=table({name:'currency_reward'},{
  id:t.string().primaryKey(),currency:t.string().index(),objective:t.string(),required:t.u64(),reward:t.u64()
});
export const currencyClaim=table({name:'currency_claim'},{id:t.string().primaryKey(),used:t.u64()});
export const currencyWallet=table({name:'currency_wallet'},{
  id:t.string().primaryKey(),owner:t.string().index(),currency:t.string(),balance:t.u64()
});
export const currencyObjective=table({name:'currency_objective'},{
  id:t.string().primaryKey(),owner:t.string().index(),objective:t.string(),total:t.u64()
});
export const currencyReceipt=table({name:'currency_receipt'},{
  id:t.string().primaryKey(),detail:t.string()
});
export const currencyOffer=table({name:'currency_offer'},{
  id:t.string().primaryKey(),owner:t.string(),give:t.string(),take:t.string(),giveUnits:t.u64(),takeUnits:t.u64()
});
export const serverDonation=table({name:'server_donation'},{
  reference:t.string().primaryKey(),issuer:t.string(),currency:t.string(),cashMinor:t.u64()
});
