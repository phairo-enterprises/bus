import {reviewEvidenceRow} from '../../axiom-gauge/community.mjs';

const max = 0xffffffff;
const pageSize = 24;
const bound = value => Number.isSafeInteger(value) && value >= 0 && value <= max;
const keyOf = (categoryId, subject) => JSON.stringify([categoryId, subject.trim().normalize('NFKC').toLowerCase()]);
const memberId = (key, offset) => JSON.stringify([key, offset]);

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
