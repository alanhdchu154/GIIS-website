// One payload for the initial HTML and Helmet's client-side route changes.
const home = require('./publicPages.json')['/'];
const url = 'https://genesisideas.school/';
const site = { '@context': 'https://schema.org', '@type': 'WebSite', name: home.title, url };
const school = {
  ...site,
  '@type': 'EducationalOrganization',
  alternateName: ['GIIS', '艾迪尔国际学校'],
  logo: url + 'logo512.png',
  description: home.description,
};

module.exports = JSON.stringify([site, school]).replace(/</g, '\\u003c');
