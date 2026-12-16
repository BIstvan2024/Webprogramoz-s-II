const express = require('express');
const Book = require('../models/Book');

const router = express.Router();

// Könyvek listázása szűréssel, kereséssel és rendezéssel
// Példa: /api/books?genre=Sci-Fi&available=true&search=dune&sort=-publishYear
router.get('/', async (req, res) => {
    try {
        const filter = {};

        if (req.query.genre) {
            filter.genre = new RegExp(`^${escapeRegex(req.query.genre)}$`, 'i');
        }

        if (req.query.available !== undefined) {
            filter.available = req.query.available === 'true';
        }

        if (req.query.search) {
            const regex = new RegExp(escapeRegex(req.query.search), 'i');
            filter.$or = [{ title: regex }, { author: regex }];
        }

        const allowedSortFields = ['title', 'author', 'genre', 'publishYear', 'createdAt', 'updatedAt'];
        let sortOption = { createdAt: -1 };

        if (req.query.sort) {
            const rawSort = req.query.sort.trim();
            const desc = rawSort.startsWith('-');
            const field = desc ? rawSort.slice(1) : rawSort;

            if (allowedSortFields.includes(field)) {
                sortOption = { [field]: desc ? -1 : 1 };
            }
        }

        const books = await Book.find(filter).sort(sortOption);
        res.json(books);
    } catch (err) {
        res.status(500).json({ error: 'Szerverhiba a könyvek lekérésekor', details: err.message });
    }
});

// Aggregáció: statisztika műfajonként (/api/books/stats)
router.get('/stats', async (req, res) => {
    try {
        const stats = await Book.aggregate([
            {
                $group: {
                    _id: '$genre',
                    totalBooks: { $sum: 1 },
                    availableBooks: {
                        $sum: { $cond: [{ $eq: ['$available', true] }, 1, 0] },
                    },
                    avgPublishYear: { $avg: '$publishYear' },
                },
            },
            {
                $project: {
                    _id: 0,
                    genre: '$_id',
                    totalBooks: 1,
                    availableBooks: 1,
                    avgPublishYear: { $round: ['$avgPublishYear', 0] },
                },
            },
            { $sort: { totalBooks: -1, genre: 1 } },
        ]);

        res.json(stats);
    } catch (err) {
        res.status(500).json({ error: 'Szerverhiba a statisztika készítésekor', details: err.message });
    }
});

// Könyv kikölcsönzése (/api/books/:id/borrow)
router.post('/:id/borrow', async (req, res) => {
    try {
        const borrower = req.body && req.body.borrowedBy ? String(req.body.borrowedBy).trim() : '';
        if (!borrower) {
            return res.status(400).json({ error: 'A kikölcsönző neve (borrowedBy) kötelező' });
        }

        const book = await Book.findById(req.params.id);
        if (!book) {
            return res.status(404).json({ error: 'A megadott ID-val nem található könyv' });
        }

        if (!book.available) {
            return res.status(400).json({ error: 'Ez a könyv jelenleg már ki van kölcsönözve' });
        }

        book.available = false;
        book.borrowedBy = borrower;
        book.borrowedAt = new Date();
        await book.save();

        res.json(book);
    } catch (err) {
        if (err.name === 'CastError') {
            return res.status(400).json({ error: 'Érvénytelen könyv azonosító formátum' });
        }
        res.status(500).json({ error: 'Szerverhiba a kikölcsönzéskor', details: err.message });
    }
});

// Könyv visszahozása (/api/books/:id/return)
router.post('/:id/return', async (req, res) => {
    try {
        const book = await Book.findById(req.params.id);
        if (!book) {
            return res.status(404).json({ error: 'A megadott ID-val nem található könyv' });
        }

        if (book.available) {
            return res.status(400).json({ error: 'Ez a könyv már elérhető a könyvtárban' });
        }

        book.available = true;
        book.borrowedBy = null;
        book.borrowedAt = null;
        await book.save();

        res.json(book);
    } catch (err) {
        if (err.name === 'CastError') {
            return res.status(400).json({ error: 'Érvénytelen könyv azonosító formátum' });
        }
        res.status(500).json({ error: 'Szerverhiba a visszahozáskor', details: err.message });
    }
});

// Egy könyv lekérése ID alapján
router.get('/:id', async (req, res) => {
    try {
        const book = await Book.findById(req.params.id);
        if (!book) {
            return res.status(404).json({ error: 'A megadott ID-val nem található könyv' });
        }
        res.json(book);
    } catch (err) {
        if (err.name === 'CastError') {
            return res.status(400).json({ error: 'Érvénytelen könyv azonosító formátum' });
        }
        res.status(500).json({ error: 'Szerverhiba', details: err.message });
    }
});

// Új könyv létrehozása
router.post('/', async (req, res) => {
    try {
        const book = await Book.create(req.body);
        res.status(201).json(book);
    } catch (err) {
        if (err.name === 'ValidationError') {
            return res.status(400).json({ error: 'Érvénytelen könyvadatok', details: err.message });
        }
        res.status(500).json({ error: 'Szerverhiba a könyv létrehozásakor', details: err.message });
    }
});

// Könyv részleges módosítása
router.patch('/:id', async (req, res) => {
    try {
        const book = await Book.findByIdAndUpdate(req.params.id, req.body, {
            new: true,
            runValidators: true,
        });
        if (!book) {
            return res.status(404).json({ error: 'A megadott ID-val nem található könyv' });
        }
        res.json(book);
    } catch (err) {
        if (err.name === 'CastError' || err.name === 'ValidationError') {
            return res.status(400).json({ error: 'Hibás kérés vagy adat', details: err.message });
        }
        res.status(500).json({ error: 'Szerverhiba a módosításkor', details: err.message });
    }
});

// Könyv törlése
router.delete('/:id', async (req, res) => {
    try {
        const book = await Book.findByIdAndDelete(req.params.id);
        if (!book) {
            return res.status(404).json({ error: 'A megadott ID-val nem található könyv' });
        }
        res.json({ message: 'Könyv sikeresen törölve', deletedId: book._id });
    } catch (err) {
        if (err.name === 'CastError') {
            return res.status(400).json({ error: 'Érvénytelen könyv azonosító formátum' });
        }
        res.status(500).json({ error: 'Szerverhiba a törléskor', details: err.message });
    }
});

function escapeRegex(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

module.exports = router;