'use strict';

// Re-exports Multi-SKU OFFER_CATALOG & helpers from config.js for clean module imports.
const {
  OFFER_CATALOG,
  getOfferCatalog,
  getOfferBySku,
  getOffer,
  isSalesEnabled,
} = require('./config');

module.exports = {
  OFFER_CATALOG,
  getOfferCatalog,
  getOfferBySku,
  getOffer,
  isSalesEnabled,
};
