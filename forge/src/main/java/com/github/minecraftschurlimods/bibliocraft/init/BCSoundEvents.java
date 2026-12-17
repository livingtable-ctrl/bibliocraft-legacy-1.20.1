package com.github.minecraftschurlimods.bibliocraft.init;

import com.github.minecraftschurlimods.bibliocraft.util.BCUtil;
import net.minecraft.sounds.SoundEvent;
import net.minecraftforge.registries.RegistryObject;

public interface BCSoundEvents {
    // @formatter:off
    RegistryObject<SoundEvent> CLOCK_CHIME          = sound("clock_chime");
    RegistryObject<SoundEvent> CLOCK_TICK           = sound("clock_tick");
    RegistryObject<SoundEvent> CLOCK_TOCK           = sound("clock_tock");
    RegistryObject<SoundEvent> DESK_BELL            = sound("desk_bell");
    RegistryObject<SoundEvent> DISPLAY_CASE_CLOSE   = sound("display_case_close");
    RegistryObject<SoundEvent> DISPLAY_CASE_OPEN    = sound("display_case_open");
    RegistryObject<SoundEvent> TAPE_MEASURE_CLOSE   = sound("tape_measure_close");
    RegistryObject<SoundEvent> TAPE_MEASURE_OPEN    = sound("tape_measure_open");
    RegistryObject<SoundEvent> TYPEWRITER_ADD_PAPER = sound("typewriter_add_paper");
    RegistryObject<SoundEvent> TYPEWRITER_CHIME     = sound("typewriter_chime");
    RegistryObject<SoundEvent> TYPEWRITER_TAKE_PAGE = sound("typewriter_take_page");
    RegistryObject<SoundEvent> TYPEWRITER_TYPE      = sound("typewriter_type");
    RegistryObject<SoundEvent> TYPEWRITER_TYPING    = sound("typewriter_typing");
    // @formatter:on

    /**
     * Registers a sound event with a variable attenuation range. NeoForge's {@code DeferredRegister} passes the id to a function, Forge's takes a supplier.
     * The result is a {@link RegistryObject}, which is not a {@link net.minecraft.core.Holder} on Forge 47: call {@code get()} where 1.21.1 calls {@code value()}.
     *
     * @param name The registry name of the sound event.
     * @return The registered sound event.
     */
    static RegistryObject<SoundEvent> sound(String name) {
        return BCRegistries.SOUND_EVENTS.register(name, () -> SoundEvent.createVariableRangeEvent(BCUtil.bcLoc(name)));
    }

    /**
     * Empty method, called by {@link BCRegistries#init(net.minecraftforge.eventbus.api.IEventBus)} to classload this class.
     */
    static void init() {
    }
}
