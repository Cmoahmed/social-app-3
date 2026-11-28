import { Schema, model } from 'mongoose';
import { z } from 'zod';

// Assignment 3 - Questions 2 and 4: DTO and Infer Type
const entryInput = z.strictObject({ details: z.strictObject({ title: z.string().trim().min(1) }) });
export type EntryInput = z.infer<typeof entryInput>;

export function courseEntries(events: string[]) {
  const schema = new Schema({
    details: { title: { type: String, required: true } },
    deletedAt: Date,
  });
  // Assignment 3 - Questions 27–29 and 33: Document validation and save hooks
  schema.pre('validate', function () { events.push('pre:validate'); });
  schema.post('validate', function () { events.push('post:validate'); });
  schema.pre('save', async function () { events.push(`pre:save:${this.isNew}`); });
  schema.post('save', function () { events.push(`post:save:${this.isNew}`); });

  // Assignment 3 - Questions 35–37: Query middleware for active entries
  const active = { deletedAt: null };
  schema.pre(['findOne', 'find', 'countDocuments', 'updateOne'], function () {
    this.and([active]);
  });
  // Assignment 3 - Questions 38–39: Query deletion and model insertion hooks
  schema.pre('deleteOne', { document: false, query: true }, function () { events.push('query:deleteOne'); });
  schema.pre('insertMany', function () { events.push('model:insertMany'); });
  // Assignment 3 - Question 34: Distinct registry name and collection name
  const Entry = model('Assignment3CourseEntry', schema, 'assignment3_course_examples');
  // Assignment 3 - Questions 6 and 8: Narrow data-access helpers
  return {
    Entry,
    create: (input: EntryInput) => Entry.create(entryInput.parse(input)),
    softDelete: (id: string) => Entry.updateOne({ _id: id }, { $set: { deletedAt: new Date() } }),
  };
}
