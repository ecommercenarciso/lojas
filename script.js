document.addEventListener('DOMContentLoaded', () => {
    // ----------------------------------------------------
    // 1. Initial Setup & State
    // ----------------------------------------------------
    const stateFilter = document.getElementById('state-filter');
    const cityFilter = document.getElementById('city-filter');
    const neighborhoodFilter = document.getElementById('neighborhood-filter');
    const clearBtn = document.getElementById('clear-filters');
    const storesGrid = document.getElementById('stores-grid');
    const emptyState = document.getElementById('empty-state');
    const storeCountEl = document.getElementById('store-count');
    const mapLoading = document.getElementById('map-loading');
    const mobileViewStoresBtn = document.getElementById('mobile-view-stores-btn');

    let map;
    let markersLayer = L.layerGroup();
    
    // Coordenadas aproximadas para centralizar o mapa por estado (Fallback se não houver pin)
    const stateCoords = {
        'Pernambuco': [-8.0476, -34.8770],
        'Ceará': [-3.7319, -38.5267],
        'Alagoas': [-9.6498, -35.7089],
        'Paraíba': [-7.1195, -34.8450],
        'Rio Grande do Norte': [-5.7945, -35.2110],
        'Bahia': [-12.9714, -38.5014],
        'Sergipe': [-10.9472, -37.0731]
    };

    // Dictionary para armazenar coordenadas (Cache) para não abusar do Nominatim API
    // Na prática, idealmente isso viria do backend. Usaremos geocoding simulado por cidade p/ demo
    const cityCoordinatesCache = {
        'Abreu e Lima': [-7.9037, -34.8983],
        'Recife': [-8.0476, -34.8770],
        'Arcoverde': [-8.4190, -37.0543],
        'Camaragibe': [-8.0225, -34.9818],
        'Carpina': [-7.8488, -35.2530],
        'Caruaru': [-8.2831, -35.9761],
        'Garanhuns': [-8.8828, -36.4969],
        'Goiana': [-7.5583, -35.0006],
        'Jaboatão dos Guararapes': [-8.1158, -35.0150],
        'Limoeiro': [-7.8741, -35.4500],
        'Palmares': [-8.6811, -35.5908],
        'Paulista': [-7.9405, -34.8725],
        'Petrolina': [-9.3958, -40.5050],
        'Salgueiro': [-8.0744, -39.1197],
        'São Lourenço da Mata': [-8.0028, -35.0211],
        'Olinda': [-8.0089, -34.8553],
        'Vitória de Santo Antão': [-8.1189, -35.2953],
        'Fortaleza': [-3.7319, -38.5267],
        'Caucaia': [-3.7350, -38.6533],
        'Juazeiro do Norte': [-7.2016, -39.3147],
        'Maracanaú': [-3.8747, -38.6256],
        'Arapiraca': [-9.7522, -36.6606],
        'Maceió': [-9.6498, -35.7089],
        'Cajazeiras': [-6.8886, -38.5564],
        'Campina Grande': [-7.2307, -35.8811],
        'Guarabira': [-6.8525, -35.4900],
        'João Pessoa': [-7.1195, -34.8450],
        'Patos': [-7.0253, -37.2800],
        'Sapé': [-7.0933, -35.2289],
        'São Gonçalo do Amarante': [-5.7900, -35.3283],
        'Mossoró': [-5.1883, -37.3444],
        'Natal': [-5.7945, -35.2110],
        'Salvador': [-12.9714, -38.5014],
        'Lauro de Freitas': [-12.8944, -38.3267],
        'Feira de Santana': [-12.2667, -38.9667],
        'Juazeiro': [-9.4306, -40.5028],
        'Paulo Afonso': [-9.3975, -38.2144],
        'Santo Antônio de Jesus': [-12.9717, -39.2608],
        'Camaçari': [-12.6975, -38.3242],
        'Aracaju': [-10.9472, -37.0731]
    };

    // ----------------------------------------------------
    // 2. Utils
    // ----------------------------------------------------
    const cleanPhone = (phone) => phone.replace(/\D/g, '');
    
    const getMapLink = (address) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`;
    
    // Add a little randomness to coordinates if multiple stores in same city so they don't overlap exactly
    const getCoords = (store, index) => {
        // Usa as coordenadas exatas geocodificadas se disponíveis
        if (store.lat && store.lng) {
            return [store.lat, store.lng];
        }
        
        // Fallback para as coordenadas da cidade
        const base = cityCoordinatesCache[store.city] || [-14.235, -51.925]; // Brazil center
        // Add tiny offset based on index to separate markers slightly
        return [base[0] + (index * 0.001), base[1] + (index * 0.001)];
    };

    // ----------------------------------------------------
    // 3. Map Initialization
    // ----------------------------------------------------
    const initMap = () => {
        // Centro do nordeste inicialmente
        map = L.map('map').setView([-9.0, -38.0], 5);
        
        L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
            subdomains: 'abcd',
            maxZoom: 20
        }).addTo(map);

        markersLayer.addTo(map);
        
        // Esconder loading
        setTimeout(() => {
            mapLoading.classList.add('opacity-0');
            setTimeout(() => mapLoading.classList.add('hidden'), 300);
        }, 500);
    };

    // ----------------------------------------------------
    // 4. Populating Filters
    // ----------------------------------------------------
    const populateSelect = (selectEl, items) => {
        const currentVal = selectEl.value;
        const defaultOption = selectEl.options[0];
        selectEl.innerHTML = '';
        selectEl.appendChild(defaultOption);
        
        items.sort().forEach(item => {
            if(!item) return;
            const option = document.createElement('option');
            option.value = item;
            option.textContent = item;
            option.className = 'text-lg'; // Força a fonte maior na opção
            selectEl.appendChild(option);
        });
        
        if (items.includes(currentVal)) {
            selectEl.value = currentVal;
        }
    };

    const updateFilters = () => {
        const states = [...new Set(stores.map(s => s.state))];
        populateSelect(stateFilter, states);
    };

    // ----------------------------------------------------
    // 5. Rendering
    // ----------------------------------------------------
    const renderCards = (filteredStores) => {
        storesGrid.innerHTML = '';
        storeCountEl.textContent = filteredStores.length;
        
        // Atualiza estado do botão mobile
        if (mobileViewStoresBtn) {
            if (filteredStores.length === 0) {
                mobileViewStoresBtn.classList.add('opacity-50', 'pointer-events-none');
                mobileViewStoresBtn.innerHTML = `Nenhuma loja encontrada`;
            } else {
                mobileViewStoresBtn.classList.remove('opacity-50', 'pointer-events-none');
                mobileViewStoresBtn.innerHTML = `Ver ${filteredStores.length} ${filteredStores.length === 1 ? 'Loja' : 'Lojas'} <i class="fa-solid fa-arrow-down ml-1"></i>`;
            }
        }
        
        if (filteredStores.length === 0) {
            emptyState.classList.remove('hidden');
            return;
        }
        
        emptyState.classList.add('hidden');
        
        filteredStores.forEach(store => {
            const phoneClean = cleanPhone(store.phone);
            const wppLink = `https://wa.me/55${phoneClean}`;
            const mapLink = getMapLink(store.address);
            
            const card = document.createElement('div');
            card.className = 'bg-white rounded-2xl shadow-sm border border-gray-100 p-6 flex flex-col justify-between hover:shadow-md transition-shadow fade-in';
            
            card.innerHTML = `
                <div>
                    <div class="flex items-center gap-2 mb-3">
                        <span class="bg-gray-100 text-gray-600 text-xs font-semibold px-2.5 py-0.5 rounded-full uppercase tracking-wide">
                            ${store.city}
                        </span>
                        ${store.neighborhood ? `<span class="bg-gray-50 border border-gray-200 text-gray-500 text-xs font-medium px-2.5 py-0.5 rounded-full line-clamp-1">${store.neighborhood}</span>` : ''}
                    </div>
                    <h3 class="text-xl font-bold text-gray-800 mb-2 leading-tight">${store.name}</h3>
                    
                    <div class="flex items-start gap-3 mt-4 text-sm text-gray-600">
                        <i class="fa-solid fa-location-dot mt-1 text-gray-400 w-4"></i>
                        <p class="leading-relaxed">${store.address}</p>
                    </div>
                    
                    <div class="flex items-start gap-3 mt-3 text-sm text-gray-600">
                        <i class="fa-regular fa-clock mt-1 text-gray-400 w-4"></i>
                        <p class="leading-relaxed">${store.hours}</p>
                    </div>
                    
                    <div class="flex items-center gap-3 mt-3 text-sm text-gray-600 font-medium">
                        <i class="fa-solid fa-phone text-gray-400 w-4"></i>
                        <p>${store.phone}</p>
                    </div>
                </div>
                
                <div class="grid grid-cols-3 gap-2 mt-6 pt-4 border-t border-gray-100">
                    <a href="${wppLink}" target="_blank" class="flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-lg hover:bg-green-50 text-green-600 transition-colors group">
                        <i class="fa-brands fa-whatsapp text-lg group-hover:scale-110 transition-transform"></i>
                        <span class="text-[10px] font-semibold uppercase tracking-wider">WhatsApp</span>
                    </a>
                    <a href="${mapLink}" target="_blank" class="flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-lg hover:bg-blue-50 text-blue-600 transition-colors group">
                        <i class="fa-solid fa-map-location-dot text-lg group-hover:scale-110 transition-transform"></i>
                        <span class="text-[10px] font-semibold uppercase tracking-wider">Rota</span>
                    </a>
                    <a href="tel:${phoneClean}" class="flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-lg hover:bg-gray-50 text-gray-700 transition-colors group">
                        <i class="fa-solid fa-phone-volume text-lg group-hover:scale-110 transition-transform"></i>
                        <span class="text-[10px] font-semibold uppercase tracking-wider">Ligar</span>
                    </a>
                </div>
            `;
            
            storesGrid.appendChild(card);
        });
    };

    const renderMapPins = (filteredStores) => {
        markersLayer.clearLayers();
        
        if(filteredStores.length === 0) return;

        const bounds = L.latLngBounds();
        let hasPins = false;

        // Custom icon
        const icon = L.divIcon({
            className: 'custom-div-icon',
            html: `<div style="background-color:#009fdb;width:24px;height:24px;border-radius:50%;border:3px solid white;box-shadow:0 2px 5px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;"><i class="fa-solid fa-store" style="color:white;font-size:10px;"></i></div>`,
            iconSize: [30, 30],
            iconAnchor: [15, 15],
            popupAnchor: [0, -15]
        });

        filteredStores.forEach((store, index) => {
            const coords = getCoords(store, index);
            if(coords) {
                hasPins = true;
                const marker = L.marker(coords, {icon: icon});
                
                // Popup
                const popupContent = `
                    <div class="custom-popup">
                        <div class="store-name">${store.name}</div>
                        <div class="store-address">${store.address}</div>
                        <a href="${getMapLink(store.address)}" target="_blank" class="popup-btn">
                            <i class="fa-solid fa-diamond-turn-right mr-1"></i> Rota
                        </a>
                    </div>
                `;
                
                marker.bindPopup(popupContent);
                markersLayer.addLayer(marker);
                bounds.extend(coords);
            }
        });

        if(hasPins) {
            map.fitBounds(bounds, { padding: [50, 50], maxZoom: 14 });
        } else if (stateFilter.value && stateCoords[stateFilter.value]) {
             map.setView(stateCoords[stateFilter.value], 7);
        }
    };

    // ----------------------------------------------------
    // 6. Filtering Logic
    // ----------------------------------------------------
    const filterData = () => {
        const sState = stateFilter.value;
        const sCity = cityFilter.value;
        const sNeigh = neighborhoodFilter.value;
        
        let filtered = stores;
        
        if (sState) filtered = filtered.filter(s => s.state === sState);
        if (sCity) filtered = filtered.filter(s => s.city === sCity);
        if (sNeigh) filtered = filtered.filter(s => s.neighborhood === sNeigh);
        
        renderCards(filtered);
        renderMapPins(filtered);
    };

    // ----------------------------------------------------
    // 7. Event Listeners
    // ----------------------------------------------------
    stateFilter.addEventListener('change', () => {
        const state = stateFilter.value;
        if(state) {
            const cities = [...new Set(stores.filter(s => s.state === state).map(s => s.city))];
            populateSelect(cityFilter, cities);
            cityFilter.disabled = false;
        } else {
            cityFilter.innerHTML = '<option value="" class="text-lg">Todas as Cidades</option>';
            cityFilter.disabled = true;
        }
        
        neighborhoodFilter.innerHTML = '<option value="" class="text-lg">Todos os Bairros</option>';
        neighborhoodFilter.disabled = true;
        
        filterData();
    });

    cityFilter.addEventListener('change', () => {
        const state = stateFilter.value;
        const city = cityFilter.value;
        
        if(city) {
            const neighs = [...new Set(stores.filter(s => s.state === state && s.city === city && s.neighborhood).map(s => s.neighborhood))];
            populateSelect(neighborhoodFilter, neighs);
            neighborhoodFilter.disabled = neighs.length === 0;
        } else {
            neighborhoodFilter.innerHTML = '<option value="" class="text-lg">Todos os Bairros</option>';
            neighborhoodFilter.disabled = true;
        }
        
        filterData();
    });

    neighborhoodFilter.addEventListener('change', filterData);

    clearBtn.addEventListener('click', () => {
        stateFilter.value = '';
        cityFilter.value = '';
        neighborhoodFilter.value = '';
        
        cityFilter.disabled = true;
        neighborhoodFilter.disabled = true;
        
        filterData();
        map.setView([-9.0, -38.0], 5);
    });

    // ----------------------------------------------------
    // 8. Bootstrap
    // ----------------------------------------------------
    initMap();
    updateFilters();
    filterData(); // Initial render
});
