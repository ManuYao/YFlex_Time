import Reveal from './Reveal';
import ScrollReveal from './ScrollReveal';

/**
 * Une BOÎTE de page (carte, bloc, section) qui arrive en cascade à l'ouverture (`Reveal`, effet E3) ET qui se révèle au
 * fil du doigt quand elle entre par le bas de l'écran (`ScrollReveal`, effet E24, validé le 11/12/2026 pour les boîtes
 * entières). Le défilement est DEHORS (il mesure la place de la boîte dans son parent), l'arrivée DEDANS.
 *
 * `style` = la place de la boîte (marges, flex, largeur) ; `innerStyle` = son aspect quand la boîte elle-même porte un fond
 * dont les calques remplissent tout (`absoluteFill`) : il reste sur la vue intérieure, qui garde ainsi son padding.
 * Hors d'un `ScrollRevealScope`, c'est un simple `Reveal` (la boîte arrive, sans effet au défilement).
 */
export default function RevealBox({ index = 0, style, innerStyle, children }) {
  return (
    <ScrollReveal style={style}>
      <Reveal index={index} style={innerStyle}>
        {children}
      </Reveal>
    </ScrollReveal>
  );
}
