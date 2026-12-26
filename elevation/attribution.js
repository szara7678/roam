export const demNotice =
  'produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30.';
export const elevationMetadata = {
  name: 'Copernicus GLO-30',
  release: '2021 AWS COG',
  source: 'https://registry.opendata.aws/copernicus-dem/',
  doi: 'https://doi.org/10.5270/ESA-c5d3d65',
  license:
    'https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/DEM/resources/license/License-COPDEM-30.pdf',
  datum: 'WGS84 / EGM2008',
  unit: 'm',
  product: 'Filtered digital surface model. Approximate terrain, not surveyed road heights.',
  notice: demNotice,
  west: 126.6,
  east: 127.4,
  south: 37.2,
  north: 37.9,
  columns: 2881,
  rows: 2521,
  arcseconds: 1,
  quantizationM: 0.25,
  origin: { lat: 37.57245, lon: 126.97688 },
  metresPerDegree: [88342, 110993],
};
