const fs = require('fs');

// Read data.js
let dataContent = fs.readFileSync('data.js', 'utf8');
// Extract the array
const storesMatch = dataContent.match(/const stores = (\[[\s\S]*?\]);/);
if (!storesMatch) {
    console.error("Could not find stores array");
    process.exit(1);
}

let stores;
// We'll evaluate the string to get the JS array
eval(`stores = ${storesMatch[1]}`);

const delay = ms => new Promise(res => setTimeout(res, ms));

async function geocode() {
    console.log(`Starting geocoding for ${stores.length} stores...`);
    
    for (let i = 0; i < stores.length; i++) {
        const store = stores[i];
        
        // Skip if already has accurate lat/lng (we didn't have any before, but just in case)
        if (store.lat && store.lng) continue;

        // Clean up the address for better geocoding results
        // "Av. Duque de Caxias, 646 - Centro, Abreu e Lima - PE, 53510-050"
        let query = store.address;
        
        // Sometimes Nominatim struggles with complex formats. Let's try the full address first.
        try {
            const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=1`, {
                headers: {
                    'User-Agent': 'NarcisoEnxovaisStoreLocator/1.0'
                }
            });
            const data = await response.json();
            
            if (data && data.length > 0) {
                store.lat = parseFloat(data[0].lat);
                store.lng = parseFloat(data[0].lon);
                console.log(`[${i+1}/${stores.length}] Success: ${store.name}`);
            } else {
                console.log(`[${i+1}/${stores.length}] Failed full address: ${store.name}. Trying without CEP/Neighborhood...`);
                // Fallback: try just street, number, city, state
                // Extract street and number roughly: "Av. Duque de Caxias, 646"
                const parts = store.address.split('-');
                if (parts.length >= 2) {
                    const streetPart = parts[0].trim();
                    const cityStatePart = parts[1].split(',')[1] ? parts[1].split(',')[1].trim() : (parts[2] ? parts[2].trim() : store.city + ' ' + store.state);
                    const fallbackQuery = `${streetPart}, ${store.city}, ${store.state}, Brazil`;
                    
                    await delay(1100); // Wait before retry
                    const fallbackRes = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(fallbackQuery)}&limit=1`, {
                        headers: { 'User-Agent': 'NarcisoEnxovaisStoreLocator/1.0' }
                    });
                    const fallbackData = await fallbackRes.json();
                    if (fallbackData && fallbackData.length > 0) {
                        store.lat = parseFloat(fallbackData[0].lat);
                        store.lng = parseFloat(fallbackData[0].lon);
                        console.log(`[${i+1}/${stores.length}] Success (Fallback): ${store.name}`);
                    } else {
                        console.log(`[${i+1}/${stores.length}] FAILED COMPLETELY: ${store.name}. Will use city center later.`);
                    }
                }
            }
        } catch (e) {
            console.error(`[${i+1}/${stores.length}] Error fetching ${store.name}:`, e.message);
        }
        
        // Nominatim policy: max 1 request per second
        await delay(1100);
    }
    
    // Write back to data.js
    const newContent = `const stores = ${JSON.stringify(stores, null, 2)};`;
    fs.writeFileSync('data.js', newContent, 'utf8');
    console.log("Geocoding complete. Updated data.js");
}

geocode();
