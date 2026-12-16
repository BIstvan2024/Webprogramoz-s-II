const mongoose = require('mongoose');

const bookSchema = new mongoose.Schema(
    {
        title: { type: String, required: true, trim: true },
        author: { type: String, required: true, trim: true },
        genre: { type: String, trim: true, default: 'General' },
        publishYear: { type: Number, min: 1400, max: 2100 },
        available: { type: Boolean, default: true },
        borrowedBy: { type: String, trim: true, default: null },
        borrowedAt: { type: Date, default: null },
    },
    { timestamps: true }
);

// Indexek a gyakoribb lekérdezések gyorsításához
bookSchema.index({ genre: 1, available: 1 });
bookSchema.index({ title: 1, author: 1 });

module.exports = mongoose.model('Book', bookSchema);