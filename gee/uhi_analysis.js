// ================================
// 1️⃣ Load Ayavana Panchayath Boundary
// ================================
var ayavana = ee.FeatureCollection(
  'projects/uhi-kochi-mapathon/assets/Ayavana_Panchayath'
);

Map.centerObject(ayavana, 12);
Map.addLayer(ayavana, {color: 'black'}, 'Ayavana Boundary');


// ================================
// 2️⃣ Load Landsat 8 (Summer Season)
// ================================
var landsat = ee.ImageCollection('LANDSAT/LC08/C02/T1_L2')
  .filterBounds(ayavana)
  .filterDate('2023-03-01', '2023-05-31')
  .median();


// ================================
// 3️⃣ Calculate Land Surface Temperature (°C)
// ================================
var thermal = landsat.select('ST_B10');

var lst = thermal
  .multiply(0.00341802)
  .add(149.0)
  .subtract(273.15)
  .rename('LST');


// ================================
// 4️⃣ Clip LST to Panchayath
// ================================
var lst_clip = lst.clip(ayavana);


// ================================
// 5️⃣ Spatial Interpolation (Noise Reduction)
// ================================
var lst_interpolated = lst_clip.focal_mean({
  radius: 1,
  units: 'pixels'
});


// ================================
// 6️⃣ UHI Index Calculation (Relative Heat)
// ================================
var meanLST = lst_interpolated.reduceRegion({
  reducer: ee.Reducer.mean(),
  geometry: ayavana.geometry(),
  scale: 30,
  maxPixels: 1e13
}).get('LST');

var uhi_index = lst_interpolated
  .subtract(ee.Number(meanLST))
  .rename('UHI');


// ================================
// 7️⃣ UHI Segmentation (Rule-based Model)
// ================================
var uhi_segments = ee.Image(0)
  .where(uhi_index.lt(-1), 1)                        // Cool
  .where(uhi_index.gte(-1).and(uhi_index.lte(1)), 2) // Neutral
  .where(uhi_index.gt(1), 3);                        // Hot

var uhiSegVis = {
  min: 1,
  max: 3,
  palette: [
    '#2c7bb6', // Cool
    '#ffffbf', // Neutral
    '#d7191c'  // Hot
  ]
};

Map.addLayer(uhi_segments, uhiSegVis, 'UHI Segmentation Zones');


// ================================
// 8️⃣ LST Visualization (Kerala Govt Style)
// ================================
var keralaGovHeatVis = {
  min: 24,
  max: 40,
  palette: [
    '#2166ac', // Cool
    '#67a9cf',
    '#ffffbf', // Normal
    '#fdae61', // Warm
    '#f46d43',
    '#a50026'  // Extreme Heat
  ]
};

Map.addLayer(
  lst_interpolated,
  keralaGovHeatVis,
  'Interpolated LST (Kerala Govt Scheme)'
);

// ================================
// LST LEGEND (Temperature °C)
// ================================
var lstLegend = ui.Panel({
  style: {
    position: 'bottom-left',
    padding: '8px 12px'
  }
});

lstLegend.add(ui.Label({
  value: 'Land Surface Temperature (°C)',
  style: { fontWeight: 'bold', margin: '0 0 6px 0' }
}));

var lstColors = [
  {color: '#2166ac', label: '< 26°C (Cool)'},
  {color: '#67a9cf', label: '26–30°C'},
  {color: '#ffffbf', label: '30–34°C (Normal)'},
  {color: '#fdae61', label: '34–37°C'},
  {color: '#a50026', label: '> 37°C (Hot)'}
];

lstColors.forEach(function(item) {
  lstLegend.add(
    ui.Panel([
      ui.Label('', {backgroundColor: item.color, padding: '8px'}),
      ui.Label(item.label, {margin: '0 0 0 6px'})
    ], ui.Panel.Layout.Flow('horizontal'))
  );
});

Map.add(lstLegend);



// ================================
// 9️⃣ UHI Index Visualization
// ================================
var uhiVis = {
  min: -3,
  max: 6,
  palette: [
    '#2166ac',
    '#67a9cf',
    '#ffffbf',
    '#fdae61',
    '#d73027'
  ]
};

Map.addLayer(uhi_index, uhiVis, 'UHI Index (Relative Heat)');


// ================================
// UHI LEGEND
// ================================
var uhiLegend = ui.Panel({
  style: {
    position: 'bottom-right',
    padding: '8px 12px'
  }
});

uhiLegend.add(ui.Label({
  value: 'Urban Heat Island Index (Δ°C)',
  style: { fontWeight: 'bold', margin: '0 0 6px 0' }
}));

var uhiColors = [
  {color: '#2c7bb6', label: 'Cooler than average'},
  {color: '#ffffbf', label: 'Near average'},
  {color: '#d7191c', label: 'UHI Hotspot'}
];

uhiColors.forEach(function(item) {
  uhiLegend.add(
    ui.Panel([
      ui.Label('', {backgroundColor: item.color, padding: '8px'}),
      ui.Label(item.label, {margin: '0 0 0 6px'})
    ], ui.Panel.Layout.Flow('horizontal'))
  );
});

Map.add(uhiLegend);


// ================================
// 🔟 NDVI Calculation
// ================================
var ndvi = landsat.normalizedDifference(['SR_B5', 'SR_B4'])
  .rename('NDVI');

var ndvi_clip = ndvi.clip(ayavana);

var ndviVis = {
  min: -0.2,
  max: 0.8,
  palette: [
    '#8b0000',
    '#ff4500',
    '#ffff00',
    '#7fff00',
    '#006400'
  ]
};

Map.addLayer(ndvi_clip, ndviVis, 'NDVI (Vegetation)');

// ================================
// 🌿 Mean NDVI in Hot & Cool Zones
// ================================

// Create masks from UHI segmentation
var hotMask = uhi_segments.eq(3);   // Hot zone
var coolMask = uhi_segments.eq(1);  // Cool zone

// Mean NDVI in Hot zones
var meanNDVI_Hot = ndvi_clip.updateMask(hotMask).reduceRegion({
  reducer: ee.Reducer.mean(),
  geometry: ayavana.geometry(),
  scale: 30,
  maxPixels: 1e13
}).get('NDVI');

// Mean NDVI in Cool zones
var meanNDVI_Cool = ndvi_clip.updateMask(coolMask).reduceRegion({
  reducer: ee.Reducer.mean(),
  geometry: ayavana.geometry(),
  scale: 30,
  maxPixels: 1e13
}).get('NDVI');

// Print results
print('🌿 Mean NDVI (Hot Zone):', meanNDVI_Hot);
print('🌿 Mean NDVI (Cool Zone):', meanNDVI_Cool);


// ================================
// NDVI LEGEND
// ================================
var ndviLegend = ui.Panel({
  style: {
    position: 'top-right',
    padding: '8px 12px'
  }
});

ndviLegend.add(ui.Label({
  value: 'NDVI (Vegetation)',
  style: { fontWeight: 'bold', margin: '0 0 6px 0' }
}));

var ndviColors = [
  {color: '#8b0000', label: 'Built-up / Bare'},
  {color: '#ff4500', label: 'Low vegetation'},
  {color: '#ffff00', label: 'Moderate vegetation'},
  {color: '#006400', label: 'Dense vegetation'}
];

ndviColors.forEach(function(item) {
  ndviLegend.add(
    ui.Panel([
      ui.Label('', {backgroundColor: item.color, padding: '8px'}),
      ui.Label(item.label, {margin: '0 0 0 6px'})
    ], ui.Panel.Layout.Flow('horizontal'))
  );
});

Map.add(ndviLegend);


// ================================
// 1️⃣1️⃣ EXPORT RESULTS
// ================================

Export.image.toDrive({
  image: ndvi_clip,
  description: 'Ayavana_NDVI',
  folder: 'EarthEngine',
  scale: 30,
  region: ayavana.geometry(),
  fileFormat: 'GeoTIFF',
  maxPixels: 1e13
});

Export.image.toDrive({
  image: lst_interpolated,
  description: 'Ayavana_LST_Interpolated',
  folder: 'EarthEngine',
  scale: 30,
  region: ayavana.geometry(),
  fileFormat: 'GeoTIFF',
  maxPixels: 1e13
});

Export.image.toDrive({
  image: uhi_index,
  description: 'Ayavana_UHI_Index',
  folder: 'EarthEngine',
  scale: 30,
  region: ayavana.geometry(),
  fileFormat: 'GeoTIFF',
  maxPixels: 1e13
});

// ================================
// 📊 AREA STATISTICS FOR UHI ZONES
// ================================

// Pixel area image (in square meters)
var pixelArea = ee.Image.pixelArea();

// Function to calculate area for a given zone value
function calculateZoneArea(zoneValue, zoneName) {
  var zoneMask = uhi_segments.eq(zoneValue);
  
  var zoneArea = pixelArea
    .updateMask(zoneMask)
    .reduceRegion({
      reducer: ee.Reducer.sum(),
      geometry: ayavana.geometry(),
      scale: 30,
      maxPixels: 1e13
    });

  return ee.Feature(null, {
    Zone: zoneName,
    Area_sqkm: ee.Number(zoneArea.get('area')).divide(1e6)
  });
}

// Calculate area for each zone
var coolZone = calculateZoneArea(1, 'Cool Zone');
var neutralZone = calculateZoneArea(2, 'Neutral Zone');
var hotZone = calculateZoneArea(3, 'Hot Zone (UHI)');

// Combine results
var uhiAreaStats = ee.FeatureCollection([
  coolZone,
  neutralZone,
  hotZone
]);

// Print area statistics
print('📊 UHI Zone Area Statistics (sq km):', uhiAreaStats);

// ================================
// 📐 TOTAL PANCHAYATH AREA
// ================================
var totalArea = pixelArea.reduceRegion({
  reducer: ee.Reducer.sum(),
  geometry: ayavana.geometry(),
  scale: 30,
  maxPixels: 1e13
}).get('area');

var totalAreaSqKm = ee.Number(totalArea).divide(1e6);

print('📐 Total Panchayath Area (sq km):', totalAreaSqKm);

// ================================
// 📊 PERCENTAGE CONTRIBUTION
// ================================

uhiAreaStats = uhiAreaStats.map(function(feature) {
  var percentage = ee.Number(feature.get('Area_sqkm'))
    .divide(totalAreaSqKm)
    .multiply(100);
  
  return feature.set('Percentage (%)', percentage);
});

print('📊 UHI Zone Area Percentage:', uhiAreaStats);


// ================================
// 🔥 ADVANCED: Click to Get Numeric Temperature
// ================================

Map.onClick(function(coords) {
  var point = ee.Geometry.Point([coords.lon, coords.lat]);

  var tempValue = lst_interpolated.reduceRegion({
    reducer: ee.Reducer.first(),
    geometry: point,
    scale: 30,
    maxPixels: 1e13
  });

  tempValue.evaluate(function(val) {
    if (val && val.LST !== null) {
      print(
        '📍 Location:',
        coords.lat.toFixed(5) + ', ' + coords.lon.toFixed(5),
        ' | 🌡 LST (°C):',
        val.LST.toFixed(2)
      );
    } else {
      print('No temperature data at this point.');
    }
  });
});
