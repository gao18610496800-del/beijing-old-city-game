#pragma once
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <cstring>

// BJC1 is little endian: 4-byte signature, followed by sections of XYZ UV
// triangle lists. Used by both Unreal and the portable CI validator.
namespace BeijingData {
struct Section {
    std::uint32_t Material;
    std::uint32_t Count;
    const std::uint8_t* Vertices;
    float At(std::size_t Index, std::size_t Channel) const {
        float Value;
        std::memcpy(&Value,Vertices+20*Index+4*Channel,4);
        return Value;
    }
};
template<class Consume>
bool Read(const std::uint8_t* Bytes, std::size_t Length, Consume Visit) {
    static_assert(sizeof(float)==4,"Expected IEEE 32-bit coordinates");
    if(!Bytes||Length<4||std::memcmp(Bytes,"BJC1",4))return false;
    std::size_t Offset=4;
    while(Offset<Length){
        if(Length-Offset<8)return false;
        Section S{};
        std::memcpy(&S.Material,Bytes+Offset,4);
        std::memcpy(&S.Count,Bytes+Offset+4,4);
        Offset+=8;
        if(S.Material>12||!S.Count||S.Count%3||S.Count>2000000||S.Count>(Length-Offset)/20)return false;
        S.Vertices=Bytes+Offset;
        for(std::size_t I=0;I<S.Count;++I)
            for(std::size_t K=0;K<5;++K)
                if(!std::isfinite(S.At(I,K)))return false;
        Visit(S);
        Offset+=std::size_t(S.Count)*20;
    }
    return true;
}
}
