import {reviewEvidenceRow} from '../../axiom-gauge/community.mjs';

const max = 0xffffffff;
const pageSize = 24;
const bound = value => Number.isSafeInteger(value) && value >= 0 && value <= max;
const keyOf = (categoryId, subject) => JSON.stringify([categoryId, subject.trim().normalize('NFKC').toLowerCase()]);
const memberId = (key, offset) => JSON.stringify([key, offset]);

export function rankGroup(item) {
  return JSON.stringify([item.type,item.categoryId??null,item.subject.normalize('NFKC').toLowerCase()]);
}

export function publicRank(db,item) {
  if (!item.supporters) return null;
  let rank=1;
  for (const bucket of db.axiomRank.group.filter(rankGroup(item))) {
    if (bucket.supporters>item.supporters) rank+=bucket.entries;
  }
  return rank;
}

// Shared newsroom discovery reads the same immutable entries, rank buckets
// and indexed evidence as the public Gauge without opening anyone's wallet.
export function newsroomGaugePage(db,packet) {
  if (packet.type==='evidence') return readEvidencePage(db,null,packet);
  if (packet.type!=='summary') throw Error('Unknown newsroom Gauge read.');
  const count=db.axiomCatalog?.id.find(0)?.count??0;
  const end=Math.min(packet.offset+pageSize,count),categories=[],reviews=[];
  for (let ordinal=packet.offset;ordinal<end;ordinal++) {
    const row=db.axiomEntry.ordinal.find(ordinal);
    const {id,type,subject,categoryId,title,supporters}=JSON.parse(row.body);
    if (type==='category') {
      const rank=publicRank(db,{type,subject,supporters});
      categories.push({id,type,subject,title,supporters,rank,selected:rank===1});
    } else reviews.push({id,type,subject,categoryId});
  }
  return {scope:'shared',categories,reviews,nextOffset:end<count?end:null};
}

// Reviews are immutable after submission. An append-only comparison index
// permits bounded page reads and a stable snapshot across subsequent pages.
export function recordEvidenceIndex(db, entry) {
  if (entry.type !== 'review') return;
  const id = keyOf(entry.categoryId, entry.subject);
  const prior = db.axiomEvidenceGroup.id.find(id);
  const ordinal = prior?.count ?? 0;
  if (ordinal === max) throw Error('Review comparison is full.');
  const group = {id, count:ordinal + 1};
  if (prior) db.axiomEvidenceGroup.id.update(group);
  else db.axiomEvidenceGroup.insert(group);
  db.axiomEvidenceMember.insert({id:memberId(id, ordinal), entry:entry.id});
}

export function readEvidencePage(db, _owner, {categoryId, subject, offset = 0, limitTotal}) {
  if (typeof categoryId !== 'string' || !categoryId.length || categoryId.length > 192 ||
      typeof subject !== 'string' || !subject.trim().length || subject.length > 120 ||
      !bound(offset) || (limitTotal !== undefined && !bound(limitTotal))) {
    return {status:400, code:'invalid_comparison', error:'Choose a review category, subject and valid page.'};
  }
  const category = db.axiomEntry.id.find(categoryId);
  if (!category || JSON.parse(category.body).type !== 'category') {
    return {status:404, code:'unknown_category', error:'Choose a published review category.'};
  }
  const id = keyOf(categoryId, subject);
  const count = db.axiomEvidenceGroup.id.find(id)?.count ?? 0;
  const total = Math.min(count, limitTotal ?? count);
  const end = Math.min(total, offset + pageSize);
  const reviews = [];
  for (let ordinal = offset; ordinal < end; ordinal++) {
    const member = db.axiomEvidenceMember.id.find(memberId(id, ordinal));
    const row = db.axiomEntry.id.find(member.entry);
    reviews.push(reviewEvidenceRow(JSON.parse(row.body)));
  }
  return {scope:'shared', categoryId, subject:subject.trim(), total, reviews, nextOffset:end < total ? end : null};
}
