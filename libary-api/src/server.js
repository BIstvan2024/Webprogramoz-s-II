require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const bookRoutes = require('./routes/bookRoutes');

const app = express();
app.use(express.json());

app.get('/health', (req, res) => {
    res.json({ status: 'ok' });
});

app.use('/api/books', bookRoutes);

const PORT = process.env.PORT || 3000;

mongoose
    .connect(process.env.MONGO_URI)
    .then(() => {
        console.log('Sikeres csatlakozás a MongoDB-hez');
        app.listen(PORT, () => {
            console.log(`Szerver fut: http://localhost:${PORT}`);
        });
    })
    .catch((err) => {
        console.error('MongoDB kapcsolódási hiba:', err.message);
        process.exit(1);
    });