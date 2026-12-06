// Registry of AI store-chat demos (product advice for online shops). To add one: create lib/store-chats/<slug>.js
// (store facts, catalog, systemPrompt, card), register it here, and add a page in /proposals with data-store="<slug>".
module.exports = {
  jessicurl: require('./jessicurl')
};
