import { useState, useCallback } from 'react';
import { getStoredLanguage, translate } from '../i18n';

export interface LocationData {
  latitude: number;
  longitude: number;
  accuracy?: number;
  address?: string;
  isManual?: boolean;
}

export interface UseGeolocationResult {
  location: LocationData | null;
  loading: boolean;
  error: string | null;
  getLocation: () => void;
  setManualLocation: (latitude: number, longitude: number, address?: string) => void;
}

export const useGeolocation = (): UseGeolocationResult => {
  const [location, setLocation] = useState<LocationData | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const reverseGeocode = async (lat: number, lng: number): Promise<string> => {
    const activeLang = getStoredLanguage();
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`, {
        headers: { 'Accept-Language': activeLang === 'ta' ? 'ta,en' : 'en' },
      });
      if (res.ok) {
        const data = await res.json();
        if (data && data.display_name) {
          return data.display_name;
        }
      }
    } catch {
      console.warn('Reverse geocoding network request failed, using coordinate fallback');
    }
    return translate(activeLang, 'geo.fallbackLocation', {
      lat: lat.toFixed(4),
      lng: lng.toFixed(4),
    });
  };

  const getLocation = useCallback(() => {
    const activeLang = getStoredLanguage();
    if (!navigator.geolocation) {
      setError(translate(activeLang, 'geo.unsupported'));
      return;
    }

    setLoading(true);
    setError(null);

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude, accuracy } = position.coords;
        const address = await reverseGeocode(latitude, longitude);

        setLocation({
          latitude,
          longitude,
          accuracy: Math.round(accuracy),
          address,
          isManual: false,
        });
        setLoading(false);
      },
      (geoError) => {
        setLoading(false);
        const errLang = getStoredLanguage();
        switch (geoError.code) {
          case geoError.PERMISSION_DENIED:
            setError(translate(errLang, 'geo.permissionDenied'));
            break;
          case geoError.POSITION_UNAVAILABLE:
            setError(translate(errLang, 'geo.unavailable'));
            break;
          case geoError.TIMEOUT:
            setError(translate(errLang, 'geo.timeout'));
            break;
          default:
            setError(translate(errLang, 'geo.unknown'));
            break;
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      }
    );
  }, []);

  const setManualLocation = useCallback((latitude: number, longitude: number, address?: string) => {
    const activeLang = getStoredLanguage();
    setLocation({
      latitude,
      longitude,
      address:
        address ||
        translate(activeLang, 'geo.fallbackLocation', {
          lat: latitude.toFixed(4),
          lng: longitude.toFixed(4),
        }),
      isManual: true,
    });
    setError(null);
  }, []);

  return {
    location,
    loading,
    error,
    getLocation,
    setManualLocation,
  };
};

export default useGeolocation;
