declare namespace L {
  type Map = any;
  type Marker = any;
  type LeafletMouseEvent = {
    latlng: { lat: number; lng: number };
  };
}

declare const L: any;

interface Window {
  L?: any;
}

