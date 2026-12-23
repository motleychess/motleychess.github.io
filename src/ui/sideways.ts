// Whether an element is in the layout for a phone held sideways. style.css alone decides when: it sets --sideways on
// frames with the class "side". Ask again whenever the element is resized, as the phone may be turned at any time.
export const sideways = (el: Element) => getComputedStyle(el).getPropertyValue('--sideways').trim() === '1';
