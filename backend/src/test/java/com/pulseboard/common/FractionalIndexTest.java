package com.pulseboard.common;

import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.Test;

class FractionalIndexTest {
  @Test
  void alwaysStaysBetweenNeighbours() {
    String a = FractionalIndex.between(null, null), b = FractionalIndex.between(a, null);
    for (int i = 0; i < 200; i++) {
      String m = FractionalIndex.between(a, b);
      assertTrue(a.compareTo(m) < 0 && m.compareTo(b) < 0, a + " < " + m + " < " + b);
      b = m;
    }
  }

  @Test
  void insertsAtStartAndEnd() {
    String f = FractionalIndex.between(null, null);
    assertTrue(FractionalIndex.between(null, f).compareTo(f) < 0);
    assertTrue(FractionalIndex.between(f, null).compareTo(f) > 0);
  }
}
