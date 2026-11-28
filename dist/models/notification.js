import { randomUUID } from 'node:crypto';
import { Schema, model } from 'mongoose';
// Assignment 3 - Requirement 2: Notification Collection
const notificationSchema = new Schema({
    notification_id: {
        type: String, required: true, default: randomUUID, unique: true,
        match: /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    },
    recipient_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    sender_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: ['new_comment', 'follow_request', 'follow_accepted'], required: true },
    // A comment ID for new_comment, otherwise a Follow document ID.
    target_id: { type: Schema.Types.ObjectId, required: true },
    is_read: { type: Boolean, default: false, required: true },
    created_at: { type: Date, default: Date.now, required: true },
}, { collection: 'notifications', autoCreate: true, autoIndex: true, versionKey: false });
notificationSchema.index({ recipient_id: 1, created_at: -1 });
export const Notification = model('Notification', notificationSchema);
//# sourceMappingURL=notification.js.map